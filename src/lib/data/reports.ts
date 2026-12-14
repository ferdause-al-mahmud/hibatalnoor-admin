import "server-only";
import { connectToDatabase } from "@/lib/db";
import { Expense } from "@/lib/models/Expense";
import { Order } from "@/lib/models/Order";

// Profit, product revenue and staff performance for a date range. Like the dashboard, a sale counts
// when the order is delivered (deliveredAt), and exchanges only add the price difference.

const SOLD_AT = { $ifNull: ["$deliveredAt", "$updatedAt"] };

function deliveredBetween(from: Date, to: Date) {
  return [
    { $match: { status: "delivered" } },
    { $addFields: { soldAt: SOLD_AT } },
    { $match: { soldAt: { $gte: from, $lt: to } } },
  ];
}

/** Each delivered order's lines, with items that came back in an exchange as negative lines. */
const NET_LINES = [
  {
    $project: {
      line: {
        $concatArrays: [
          "$items",
          {
            $map: {
              input: { $ifNull: ["$exchangeReturns", []] },
              in: {
                productId: "$$this.productId",
                name: "$$this.name",
                image: "$$this.image",
                price: "$$this.price",
                quantity: { $multiply: ["$$this.quantity", -1] },
              },
            },
          },
        ],
      },
    },
  },
  { $unwind: "$line" },
  {
    $lookup: {
      from: "products",
      localField: "line.productId",
      foreignField: "_id",
      as: "product",
      pipeline: [{ $project: { costPrice: 1, productType: 1, category: 1 } }],
    },
  },
  { $addFields: { costPrice: { $first: "$product.costPrice" } } },
];

export type ProfitReport = {
  orders: number;
  /** What customers paid for delivered orders (incl. delivery charges, after discounts). */
  revenue: number;
  productSales: number;
  deliveryCharges: number;
  discounts: number;
  /** Cost of the goods sold, from each product's cost price. */
  costOfGoods: number;
  /** Units sold whose product has no cost price, so the cost is understated. */
  unitsWithoutCost: number;
  courierFees: number;
  expenses: number;
  expensesByCategory: { category: string; total: number }[];
  grossProfit: number;
  netProfit: number;
  returned: { orders: number; value: number };
  cancelled: { orders: number; value: number };
  byPayment: { method: string; orders: number; revenue: number }[];
  byChannel: { channel: string; orders: number; revenue: number }[];
  byDay: { day: string; revenue: number; orders: number }[];
};

export async function getProfitReport(from: Date, to: Date): Promise<ProfitReport> {
  await connectToDatabase();
  const [totals, cost, expenses, closed, byPayment, byChannel, byDay] = await Promise.all([
    Order.aggregate<{ orders: number; revenue: number; productSales: number; deliveryCharges: number; discounts: number; courierFees: number }>([
      ...deliveredBetween(from, to),
      {
        $group: {
          _id: null,
          orders: { $sum: { $cond: [{ $ifNull: ["$exchangeOf", false] }, 0, 1] } },
          revenue: { $sum: "$total" },
          productSales: { $sum: "$subtotal" },
          deliveryCharges: { $sum: "$shippingCost" },
          discounts: { $sum: { $add: [{ $ifNull: ["$couponDiscount", 0] }, { $ifNull: ["$discount", 0] }, { $ifNull: ["$exchangeCredit", 0] }] } },
          courierFees: { $sum: { $ifNull: ["$courier.deliveryFee", 0] } },
        },
      },
    ]),
    Order.aggregate<{ costOfGoods: number; unitsWithoutCost: number }>([
      ...deliveredBetween(from, to),
      ...NET_LINES,
      {
        $group: {
          _id: null,
          costOfGoods: { $sum: { $multiply: [{ $ifNull: ["$costPrice", 0] }, "$line.quantity"] } },
          unitsWithoutCost: { $sum: { $cond: [{ $gt: ["$costPrice", null] }, 0, { $max: ["$line.quantity", 0] }] } },
        },
      },
    ]),
    Expense.aggregate<{ _id: string; total: number }>([
      { $match: { date: { $gte: from, $lt: to } } },
      { $group: { _id: "$category", total: { $sum: "$amount" } } },
      { $sort: { total: -1 } },
    ]),
    Order.aggregate<{ _id: string; orders: number; value: number }>([
      { $match: { status: { $in: ["returned", "cancelled"] }, updatedAt: { $gte: from, $lt: to } } },
      { $group: { _id: "$status", orders: { $sum: 1 }, value: { $sum: "$total" } } },
    ]),
    Order.aggregate<{ _id: string | null; orders: number; revenue: number }>([
      ...deliveredBetween(from, to),
      { $group: { _id: "$paymentOption", orders: { $sum: 1 }, revenue: { $sum: "$total" } } },
      { $sort: { revenue: -1 } },
    ]),
    Order.aggregate<{ _id: string | null; orders: number; revenue: number }>([
      ...deliveredBetween(from, to),
      {
        $group: {
          _id: { $cond: [{ $eq: ["$source", "admin"] }, { $ifNull: ["$channel", "Manual"] }, "Website"] },
          orders: { $sum: 1 },
          revenue: { $sum: "$total" },
        },
      },
      { $sort: { revenue: -1 } },
    ]),
    Order.aggregate<{ _id: string; revenue: number; orders: number }>([
      ...deliveredBetween(from, to),
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$soldAt", timezone: "Asia/Dhaka" } },
          revenue: { $sum: "$total" },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const t = totals[0] ?? { orders: 0, revenue: 0, productSales: 0, deliveryCharges: 0, discounts: 0, courierFees: 0 };
  const costOfGoods = cost[0]?.costOfGoods ?? 0;
  const expenseTotal = expenses.reduce((sum, row) => sum + row.total, 0);
  const grossProfit = t.revenue - costOfGoods;
  const closedOf = (status: string) => {
    const row = closed.find((item) => item._id === status);
    return { orders: row?.orders ?? 0, value: row?.value ?? 0 };
  };

  return {
    orders: t.orders,
    revenue: t.revenue,
    productSales: t.productSales,
    deliveryCharges: t.deliveryCharges,
    discounts: t.discounts,
    costOfGoods,
    unitsWithoutCost: cost[0]?.unitsWithoutCost ?? 0,
    courierFees: t.courierFees,
    expenses: expenseTotal,
    expensesByCategory: expenses.map((row) => ({ category: row._id, total: row.total })),
    grossProfit,
    netProfit: grossProfit - t.courierFees - expenseTotal,
    returned: closedOf("returned"),
    cancelled: closedOf("cancelled"),
    byPayment: byPayment.map((row) => ({ method: row._id === "bkash" ? "bKash" : "Cash on delivery", orders: row.orders, revenue: row.revenue })),
    byChannel: byChannel.map((row) => ({ channel: row._id ?? "Manual", orders: row.orders, revenue: row.revenue })),
    byDay: byDay.map((row) => ({ day: row._id, revenue: row.revenue, orders: row.orders })),
  };
}

export type ProductReportRow = {
  productId: string;
  name: string;
  image: string | null;
  units: number;
  revenue: number;
  cost: number | null;
  profit: number | null;
};

export async function getProductReport(from: Date, to: Date): Promise<ProductReportRow[]> {
  await connectToDatabase();
  const rows = await Order.aggregate<{ _id: string; name: string; image: string | null; units: number; revenue: number; cost: number; missingCost: number }>([
    ...deliveredBetween(from, to),
    ...NET_LINES,
    {
      $group: {
        _id: "$line.productId",
        name: { $last: "$line.name" },
        image: { $last: "$line.image" },
        units: { $sum: "$line.quantity" },
        revenue: { $sum: { $multiply: ["$line.price", "$line.quantity"] } },
        cost: { $sum: { $multiply: [{ $ifNull: ["$costPrice", 0] }, "$line.quantity"] } },
        missingCost: { $sum: { $cond: [{ $gt: ["$costPrice", null] }, 0, 1] } },
      },
    },
    { $match: { units: { $ne: 0 } } },
    { $sort: { revenue: -1 } },
    { $limit: 200 },
  ]);
  return rows.map((row) => ({
    productId: row._id,
    name: row.name,
    image: row.image ?? null,
    units: row.units,
    revenue: row.revenue,
    cost: row.missingCost ? null : row.cost,
    profit: row.missingCost ? null : row.revenue - row.cost,
  }));
}

export type StaffReportRow = {
  name: string;
  /** Orders this person entered (manual orders and exchanges). */
  entered: number;
  enteredValue: number;
  /** Of those, how many were delivered / cancelled or returned. */
  enteredDelivered: number;
  enteredFailed: number;
  /** Status changes this person made, by the status they set. */
  confirmed: number;
  shipped: number;
  delivered: number;
  cancelled: number;
};

/** What each staff member did in the range: orders entered and status updates made. */
export async function getStaffReport(from: Date, to: Date): Promise<StaffReportRow[]> {
  await connectToDatabase();
  const [entered, actions] = await Promise.all([
    Order.aggregate<{ _id: string; entered: number; value: number; delivered: number; failed: number }>([
      { $match: { source: "admin", createdBy: { $exists: true, $ne: "" }, createdAt: { $gte: from, $lt: to } } },
      {
        $group: {
          _id: "$createdBy",
          entered: { $sum: 1 },
          value: { $sum: "$total" },
          delivered: { $sum: { $cond: [{ $eq: ["$status", "delivered"] }, 1, 0] } },
          failed: { $sum: { $cond: [{ $in: ["$status", ["cancelled", "returned"]] }, 1, 0] } },
        },
      },
    ]),
    Order.aggregate<{ _id: { by: string; status: string }; count: number }>([
      { $match: { "statusHistory.at": { $gte: from, $lt: to } } },
      { $unwind: "$statusHistory" },
      {
        $match: {
          "statusHistory.at": { $gte: from, $lt: to },
          "statusHistory.by": { $nin: [null, "", "customer", "system", "Website"] },
          "statusHistory.status": { $in: ["confirmed", "shipped", "delivered", "cancelled"] },
        },
      },
      { $group: { _id: { by: "$statusHistory.by", status: "$statusHistory.status" }, count: { $sum: 1 } } },
    ]),
  ]);

  const rows = new Map<string, StaffReportRow>();
  const row = (name: string) => {
    let existing = rows.get(name);
    if (!existing) {
      existing = { name, entered: 0, enteredValue: 0, enteredDelivered: 0, enteredFailed: 0, confirmed: 0, shipped: 0, delivered: 0, cancelled: 0 };
      rows.set(name, existing);
    }
    return existing;
  };
  for (const item of entered) {
    const r = row(item._id);
    r.entered = item.entered;
    r.enteredValue = item.value;
    r.enteredDelivered = item.delivered;
    r.enteredFailed = item.failed;
  }
  for (const item of actions) {
    const r = row(item._id.by);
    const status = item._id.status as "confirmed" | "shipped" | "delivered" | "cancelled";
    r[status] += item.count;
  }
  return [...rows.values()].sort((a, b) => b.entered + b.confirmed - (a.entered + a.confirmed));
}
