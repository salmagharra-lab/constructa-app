import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import Header from "@/components/Header";
import { requireRole } from "@/lib/auth";
import { backendGet } from "@/lib/backend";
import { APP_TIMEZONE } from "@/lib/time";

// Shop data copied from Neon (supabase/migrations/0002_grants_and_shop.sql). Managers only (RLS).

const PAGE_SIZE = 50;
const TABS = ["orders", "products", "customers"] as const;
type Tab = (typeof TABS)[number];
const STATUSES = ["pending", "paid", "shipped", "delivered", "cancelled"] as const;

type Summary = { customers: number; products: number; orders: number; revenue: number };
type OrderRow = { id: number; order_date: string; status: string; customer: string; city: string; total: number; items: number };
type ProductRow = { id: number; name: string; price: number; stock: number; categories: { name: string } | null };
type CustomerRow = { id: number; name: string; email: string; city: string; orders: number; spent: number };

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-900",
  paid: "bg-sky-100 text-sky-900",
  shipped: "bg-violet-100 text-violet-900",
  delivered: "bg-emerald-100 text-emerald-900",
  cancelled: "bg-stone-200 text-stone-700",
};

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; page?: string; status?: string }>;
}) {
  const { supabase, profile } = await requireRole("manager");
  const t = await getTranslations("shop");
  const locale = await getLocale();
  const sp = await searchParams;
  const tab: Tab = TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : "orders";
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const status = STATUSES.includes(sp.status as (typeof STATUSES)[number]) ? sp.status : undefined;
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const num = new Intl.NumberFormat(locale, { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  const int = new Intl.NumberFormat(locale);
  const date = new Intl.DateTimeFormat(locale, { timeZone: APP_TIMEZONE, dateStyle: "medium" });

  // Totals come from the backend service when BACKEND_URL is set; otherwise straight from Supabase.
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const summary =
    (await backendGet<Summary>("/api/shop/summary", session?.access_token ?? "")) ??
    (await supabase.from("shop_summary").select("*").maybeSingle<Summary>()).data;

  let total = 0;
  let orders: OrderRow[] = [];
  let products: ProductRow[] = [];
  let customers: CustomerRow[] = [];
  if (tab === "orders") {
    let q = supabase.from("order_totals").select("*", { count: "exact" }).order("order_date", { ascending: false });
    if (status) q = q.eq("status", status);
    const { data, count } = await q.range(from, to).returns<OrderRow[]>();
    orders = data ?? [];
    total = count ?? 0;
  } else if (tab === "products") {
    const { data, count } = await supabase
      .from("products")
      .select("id, name, price, stock, categories(name)", { count: "exact" })
      .order("id")
      .range(from, to)
      .returns<ProductRow[]>();
    products = data ?? [];
    total = count ?? 0;
  } else {
    const { data, count } = await supabase
      .from("customer_totals")
      .select("id, name, email, city, orders, spent", { count: "exact" })
      .order("spent", { ascending: false })
      .range(from, to)
      .returns<CustomerRow[]>();
    customers = data ?? [];
    total = count ?? 0;
  }
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (p: { tab?: Tab; page?: number; status?: string }) => {
    const params = new URLSearchParams();
    params.set("tab", p.tab ?? tab);
    if ((p.page ?? 1) > 1) params.set("page", String(p.page));
    const s = "status" in p ? p.status : status;
    if (s && (p.tab ?? tab) === "orders") params.set("status", s);
    return `/manager/shop?${params}`;
  };

  const th = "px-3 py-2 text-start text-xs font-semibold text-stone-600";
  const td = "px-3 py-2 align-top";

  return (
    <>
      <Header home="/manager" name={profile.full_name} />
      <main id="main" tabIndex={-1} className="mx-auto max-w-5xl space-y-6 p-4 pb-16">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">🛒 {t("title")}</h1>
          <Link href="/manager" className="ms-auto text-sm font-medium text-amber-800 underline">
            {t("back")}
          </Link>
        </div>
        <p className="text-sm text-stone-600">{t("source")}</p>

        {!summary ? (
          <p className="card text-stone-600">{t("empty")}</p>
        ) : (
          <>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(
                [
                  ["customers", int.format(summary.customers)],
                  ["products", int.format(summary.products)],
                  ["orders", int.format(summary.orders)],
                  ["revenue", num.format(summary.revenue)],
                ] as const
              ).map(([key, value]) => (
                <li key={key} className="card">
                  <span className="block text-sm text-stone-600">{t(`stat.${key}`)}</span>
                  <span className="block text-2xl font-bold tabular-nums">{value}</span>
                </li>
              ))}
            </ul>

            <nav aria-label={t("title")} className="flex flex-wrap gap-2">
              {TABS.map((k) => (
                <Link
                  key={k}
                  href={href({ tab: k, page: 1, status: undefined })}
                  aria-current={k === tab ? "page" : undefined}
                  className={`min-h-10 rounded-xl border px-4 py-2 text-sm font-semibold ${
                    k === tab ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white text-stone-800"
                  }`}
                >
                  {t(`tab.${k}`)}
                </Link>
              ))}
            </nav>

            <section className="card overflow-x-auto p-0">
              {tab === "orders" && (
                <>
                  <form className="flex flex-wrap items-center gap-2 border-b border-stone-200 p-3">
                    <input type="hidden" name="tab" value="orders" />
                    <label htmlFor="status" className="text-sm text-stone-600">
                      {t("status")}
                    </label>
                    <select id="status" name="status" defaultValue={status ?? ""} className="input min-h-10 w-auto">
                      <option value="">{t("allStatuses")}</option>
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {t(`statuses.${s}`)}
                        </option>
                      ))}
                    </select>
                    <button className="btn-ghost min-h-10">{t("filter")}</button>
                  </form>
                  <table className="w-full text-sm">
                    <caption className="sr-only">{t("tab.orders")}</caption>
                    <thead className="bg-stone-50">
                      <tr>
                        <th scope="col" className={th}>#</th>
                        <th scope="col" className={th}>{t("date")}</th>
                        <th scope="col" className={th}>{t("customer")}</th>
                        <th scope="col" className={th}>{t("city")}</th>
                        <th scope="col" className={th}>{t("status")}</th>
                        <th scope="col" className={th}>{t("items")}</th>
                        <th scope="col" className={th}>{t("total")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((o) => (
                        <tr key={o.id} className="border-t border-stone-100">
                          <td className={`${td} tabular-nums`}>{o.id}</td>
                          <td className={td}>{date.format(new Date(o.order_date))}</td>
                          <td className={td}>{o.customer}</td>
                          <td className={td}>{o.city}</td>
                          <td className={td}>
                            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[o.status] ?? ""}`}>
                              {t(`statuses.${o.status as (typeof STATUSES)[number]}`)}
                            </span>
                          </td>
                          <td className={`${td} tabular-nums`}>{o.items}</td>
                          <td className={`${td} tabular-nums font-semibold`}>{num.format(o.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}

              {tab === "products" && (
                <table className="w-full text-sm">
                  <caption className="sr-only">{t("tab.products")}</caption>
                  <thead className="bg-stone-50">
                    <tr>
                      <th scope="col" className={th}>#</th>
                      <th scope="col" className={th}>{t("product")}</th>
                      <th scope="col" className={th}>{t("category")}</th>
                      <th scope="col" className={th}>{t("price")}</th>
                      <th scope="col" className={th}>{t("stock")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((p) => (
                      <tr key={p.id} className="border-t border-stone-100">
                        <td className={`${td} tabular-nums`}>{p.id}</td>
                        <td className={td}>{p.name}</td>
                        <td className={td}>{p.categories?.name ?? "—"}</td>
                        <td className={`${td} tabular-nums`}>{num.format(p.price)}</td>
                        <td className={`${td} tabular-nums ${p.stock === 0 ? "font-semibold text-red-700" : ""}`}>
                          {int.format(p.stock)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {tab === "customers" && (
                <table className="w-full text-sm">
                  <caption className="sr-only">{t("tab.customers")}</caption>
                  <thead className="bg-stone-50">
                    <tr>
                      <th scope="col" className={th}>{t("customer")}</th>
                      <th scope="col" className={th}>{t("email")}</th>
                      <th scope="col" className={th}>{t("city")}</th>
                      <th scope="col" className={th}>{t("tab.orders")}</th>
                      <th scope="col" className={th}>{t("spent")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((c) => (
                      <tr key={c.id} className="border-t border-stone-100">
                        <td className={td}>{c.name}</td>
                        <td className={td} dir="ltr">
                          {c.email}
                        </td>
                        <td className={td}>{c.city}</td>
                        <td className={`${td} tabular-nums`}>{c.orders}</td>
                        <td className={`${td} tabular-nums font-semibold`}>{num.format(c.spent)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            {pages > 1 && (
              <nav aria-label={t("pagination")} className="flex items-center justify-center gap-3">
                {page > 1 ? (
                  <Link href={href({ page: page - 1 })} className="btn-ghost min-h-10">
                    {t("prev")}
                  </Link>
                ) : null}
                <span className="text-sm text-stone-600">{t("pageOf", { page, pages })}</span>
                {page < pages ? (
                  <Link href={href({ page: page + 1 })} className="btn-ghost min-h-10">
                    {t("next")}
                  </Link>
                ) : null}
              </nav>
            )}
          </>
        )}
      </main>
    </>
  );
}
