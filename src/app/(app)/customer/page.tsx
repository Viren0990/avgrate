import OrdersScreen from "@/components/OrdersScreen";

export const metadata = { title: "Customer Orders · Gold Avg Tracker" };

export default function Page() {
  return <OrdersScreen side="customer" />;
}
