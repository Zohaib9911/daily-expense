import mongoose from "mongoose";
import { notFound, redirect } from "next/navigation";
import { requirePageRole } from "@/lib/auth-helpers";
import connectDB from "@/lib/db";
import { dayKey, todayKarachi } from "@/lib/dates";
import Order from "@/models/Order";
import FreshOnVisit from "@/components/FreshOnVisit";
import OrderForm from "../../OrderForm";

export const metadata = { title: "Edit order" };

// OWNER ONLY (managers are sent back to the dashboard by requirePageRole; the server action checks again).
export default async function EditOrderPage({ params }) {
  const { id } = await params;
  await requirePageRole(["admin"]);
  if (!mongoose.isValidObjectId(id)) notFound();

  await connectDB();
  const o = await Order.findById(id).lean(); // a voided order is left out (not found)
  if (!o) notFound();
  if (o.status === "cancelled") redirect(`/orders/${id}`); // move it back to Pending first

  const initial = {
    customerName: o.customerName || "",
    customerPhone: o.customerPhone || "",
    address: o.address || "",
    items: o.items.map((it) => ({ name: it.name, qty: String(it.qty), rate: String(it.rate) })),
    discount: o.discount ? String(o.discount) : "",
    deliveryDate: o.deliveryDate ? dayKey(o.deliveryDate) : "",
    notes: o.notes || "",
    photos: o.photos || [],
  };

  return (
    <FreshOnVisit resetKey={id}>
      <OrderForm
        mode="edit"
        orderId={id}
        orderNo={o.orderNo}
        initial={initial}
        received={o.advanceReceived}
        orderDateKey={dayKey(o.orderDate)}
        originalNet={o.netAmount}
        today={todayKarachi()}
      />
    </FreshOnVisit>
  );
}
