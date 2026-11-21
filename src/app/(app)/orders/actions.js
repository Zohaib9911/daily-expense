"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import connectDB from "@/lib/db";
import Order from "@/models/Order";
import { AppError, requireRole } from "@/lib/auth-helpers";
import { createWithAudit, logAudit, updateWithAudit } from "@/lib/audit";
import { recordPayment } from "@/lib/order-payments";
import { dayKey, entryDateFromKey, noonOfKey } from "@/lib/dates";
import { ORDER_TRANSITIONS } from "@/lib/constants";
import { WRITER_ROLES } from "@/lib/nav";
import { fieldErrors } from "@/lib/validation/expense";
import { orderEditSchema, orderSchema } from "@/lib/validation/order";
import { uploadExists } from "@/lib/uploads";

async function run(fn) {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof AppError) return { ok: false, error: err.message };
    if (err?.name === "ValidationError") {
      return { ok: false, error: Object.values(err.errors)[0]?.message || "Invalid data" };
    }
    throw err;
  }
}

/**
 * Create an order. If an advance was received, a Payment (type order_advance) is created
 * through recordPayment(), the same path "Receive Payment" uses, so order and payment agree.
 */
export async function createOrder(input) {
  return run(async () => {
    const user = await requireRole(WRITER_ROLES);
    await connectDB();

    const parsed = orderSchema.safeParse(input);
    if (!parsed.success) {
      const errors = fieldErrors(parsed.error);
      return { ok: false, error: Object.values(errors)[0], fieldErrors: errors };
    }
    const v = parsed.data;

    // Photos must really be uploaded files (and no repeats).
    const photos = [...new Set(v.photos)];
    for (const url of photos) {
      if (!(await uploadExists(url))) {
        return { ok: false, error: "A photo was not found. Please add it again.", fieldErrors: { photos: "A photo was not found. Please add it again." } };
      }
    }

    const order = await createWithAudit(
      Order,
      {
        customerName: v.customerName,
        customerPhone: v.customerPhone || undefined,
        address: v.address || undefined,
        items: v.items.map((it) => ({ name: it.name, qty: it.qty, rate: it.rate })),
        discount: v.discount,
        advanceReceived: 0, // set by the payment below, never typed in directly
        status: "pending",
        orderDate: entryDateFromKey(v.orderDate),
        deliveryDate: v.deliveryDate ? noonOfKey(v.deliveryDate) : undefined,
        notes: v.notes || undefined,
        photos,
      },
      user
    );

    if (v.advance > 0) {
      try {
        await recordPayment(
          {
            orderId: order.id,
            amount: v.advance,
            method: v.advanceMethod,
            type: "order_advance",
            dateKey: v.orderDate,
            note: "Advance with order",
          },
          user
        );
      } catch (err) {
        if (err instanceof AppError) {
          revalidatePath("/orders");
          return {
            ok: true,
            id: order.id,
            warning: `The order was saved, but the advance was not recorded: ${err.message} Use "Receive Payment" on the order.`,
          };
        }
        throw err;
      }
    }

    revalidatePath("/orders");
    revalidatePath("/payments");
    return { ok: true, id: order.id };
  });
}

/**
 * Change an existing order (customer asked for something extra, a price changed...). OWNER ONLY: only the admin may
 * do this, never the manager. Editable: customer details, items (add / change / remove), discount, delivery date, notes and
 * photos. NOT editable here: the order date, the payments and the status. The totals are recomputed by the model, the old and
 * new order are both stored in the audit log, and the new net amount can't drop below what was already received.
 */
export async function updateOrder(id, input) {
  return run(async () => {
    const user = await requireRole(["admin"]);
    await connectDB();
    if (!mongoose.isValidObjectId(id)) throw new AppError("Order not found", 404);

    const order = await Order.findById(id).setOptions({ showVoided: true }).lean();
    if (!order || order.isVoided) throw new AppError("Order not found", 404);
    if (order.status === "cancelled") {
      throw new AppError("A cancelled order can't be edited. Move it back to Pending first.", 409);
    }

    const parsed = orderEditSchema({ received: order.advanceReceived, orderDate: dayKey(order.orderDate) }).safeParse(input);
    if (!parsed.success) {
      const errors = fieldErrors(parsed.error);
      return { ok: false, error: Object.values(errors)[0], fieldErrors: errors };
    }
    const v = parsed.data;

    // Only photos that are new on this order need to be checked (the old ones were checked when they were added).
    const photos = [...new Set(v.photos)];
    for (const url of photos.filter((u) => !(order.photos || []).includes(u))) {
      if (!(await uploadExists(url))) {
        return { ok: false, error: "A photo was not found. Please add it again.", fieldErrors: { photos: "A photo was not found. Please add it again." } };
      }
    }

    const oldDelivery = order.deliveryDate ? dayKey(order.deliveryDate) : "";
    const updates = {
      customerName: v.customerName,
      customerPhone: v.customerPhone || undefined,
      address: v.address || undefined,
      items: v.items.map((it) => ({ name: it.name, qty: it.qty, rate: it.rate })),
      discount: v.discount,
      notes: v.notes || undefined,
      photos,
    };
    if (v.deliveryDate !== oldDelivery) updates.deliveryDate = v.deliveryDate ? noonOfKey(v.deliveryDate) : undefined;

    // advanceReceived, status and orderDate are deliberately not in `updates`; the model recomputes total/net/balance.
    const doc = await updateWithAudit(Order, id, updates, user);

    revalidatePath("/", "layout");
    revalidatePath(`/orders/${id}`);
    return { ok: true, id, before: order.netAmount, after: doc.netAmount, balance: doc.balance };
  });
}

/**
 * Move an order to another status. This is NOT blocked by the daily-closing lock: the lock
 * protects the money entries of a closed day, and an order made on a closed day still has to be
 * produced and delivered later. The change is audit-logged.
 */
export async function changeOrderStatus(id, status) {
  return run(async () => {
    const user = await requireRole(WRITER_ROLES);
    await connectDB();
    if (!mongoose.isValidObjectId(id)) throw new AppError("Order not found", 404);

    const order = await Order.findById(id).setOptions({ showVoided: true });
    if (!order || order.isVoided) throw new AppError("Order not found", 404);
    if (!(ORDER_TRANSITIONS[order.status] || []).includes(status)) {
      throw new AppError(`An order that is ${order.status.replace("_", " ")} can't be changed to ${String(status).replace("_", " ")}`, 409);
    }

    const oldValue = { status: order.status };
    order.status = status;
    order.updatedBy = user.id;
    await order.save();
    await logAudit({ collectionName: "orders", recordId: order._id, action: "update", oldValue, newValue: { status }, user });

    revalidatePath("/orders");
    revalidatePath(`/orders/${id}`);
    return { ok: true };
  });
}
