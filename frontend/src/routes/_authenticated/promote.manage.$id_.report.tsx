import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api";
import { BackBar, EmptyCard, SkeletonBlock } from "@/components/tg";
import { Initials } from "@/components/promote/shared";
import { fmtCr, fmtDay, peKeys, plural, ugx, type PeReport } from "@/lib/promote";

export const Route = createFileRoute("/_authenticated/promote/manage/$id_/report")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "Campaign report — Tuungane" }] }),
  component: ReportPage,
});

function Kpi({ label, value, sub, green }: { label: string; value: string; sub: string; green?: boolean }) {
  return (
    <div className="rounded-[14px] bg-white p-3">
      <div className="text-[12px] font-semibold text-muted-foreground">{label}</div>
      <div className={`mt-0.5 text-[22px] font-bold ${green ? "text-[#15803D]" : "text-navy"}`}>{value}</div>
      <div className="text-[12px] text-muted-foreground">{sub}</div>
    </div>
  );
}

function ReportPage() {
  const { id } = Route.useParams();
  const { data: r, isLoading } = useQuery({
    queryKey: peKeys.report(id),
    queryFn: async () => (await apiClient<{ data: PeReport }>(`/promote/provider/campaigns/${id}/report`)).data,
  });
  if (isLoading) return <div className="mx-auto max-w-2xl p-4"><SkeletonBlock className="h-[400px]" /></div>;
  if (!r) return <div className="mx-auto max-w-2xl p-4"><EmptyCard title="Report not available" /></div>;
  const top = Math.max(1, r.visits);
  const bar = (label: string, n: number, color: string) => (
    <div className="flex items-center gap-2.5">
      <span className="w-[92px] text-[14px]">{label}</span>
      <span className="h-[26px] flex-1 overflow-hidden rounded-[7px] bg-[#F2F2F7]"><span className="block h-full rounded-[7px]" style={{ width: `${Math.max(n ? 4 : 0, Math.round((n / top) * 100))}%`, background: color }} /></span>
      <span className="w-10 text-right text-[15px] font-bold">{n}</span>
    </div>
  );
  return (
    <div className="min-h-screen bg-background pb-10">
      <div className="mx-auto max-w-2xl">
        <BackBar to={`/promote/manage/${id}`} label="Campaign" />
        <div className="px-4 pt-0.5">
          <h1 className="tg-title">Report</h1>
          <p className="mt-1.5 text-[15px] text-muted-foreground">{r.title} · {fmtDay(r.starts_at)}–{fmtDay(r.ends_at)}</p>
        </div>
        <div className="grid grid-cols-2 gap-2.5 px-4 pt-4">
          <Kpi label="Cost per enquiry" value={r.cost_per_enquiry_ugx != null ? ugx(r.cost_per_enquiry_ugx) : "—"} sub={plural(r.enquiries, "enquiry", "enquiries")} />
          <Kpi label="Cost per customer" value={r.cost_per_customer_ugx != null ? ugx(r.cost_per_customer_ugx) : "—"} sub={plural(r.customers, "customer")} green />
          <Kpi label="Enquiry → customer" value={r.conversion != null ? `${Math.round(r.conversion * 100)}%` : "—"} sub="of enquiries became customers" />
          <Kpi label="Rewards paid so far" value={ugx(r.spent_ugx)} sub={`of ${ugx(r.pool_ugx)} reward budget`} />
        </div>
        <div className="px-4 pb-2.5 pt-[22px]"><h2 className="tg-h2">From link to customer</h2></div>
        <div className="tg-card mx-4 flex flex-col gap-2.5 p-3.5">
          {bar("Link visits", r.visits, "#CBD5E1")}
          {bar("Enquiries", r.enquiries, "#F59E0B")}
          {bar("Customers", r.customers, "#15803D")}
        </div>
        <div className="flex items-baseline justify-between px-4 pb-2.5 pt-[22px]"><h2 className="tg-h2">Best promoters</h2><span className="text-[13px] text-muted-foreground">by customers</span></div>
        {r.best_promoters.length ? (
          <div className="tg-card mx-4 overflow-hidden">
            {r.best_promoters.map((p, i) => (
              <div key={`${p.name}-${i}`}>
                {i ? <div className="ml-[80px] h-[0.5px] bg-[rgba(60,60,67,0.16)]" /> : null}
                <div className="flex items-center gap-3 px-3.5 py-[11px]">
                  <span className="w-[18px] text-[14px] font-bold text-muted-foreground">{i + 1}</span>
                  <Initials name={p.name} src={p.avatar_url} size={36} />
                  <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{p.name}</span><span className="block text-[13px] text-muted-foreground">{plural(p.enquiries, "enquiry", "enquiries")} · {plural(p.customers, "customer")}</span></span>
                  <span className="text-[15px] font-bold text-navy">{fmtCr(p.credits)} cr</span>
                </div>
              </div>
            ))}
          </div>
        ) : <div className="mx-4"><EmptyCard title="No promoter results yet" /></div>}
        <div className="px-4 pt-4"><Link to="/promote/new" className="flex h-[52px] items-center justify-center rounded-[14px] bg-[rgba(11,31,58,0.07)] text-[16px] font-semibold text-navy">Run another campaign</Link></div>
      </div>
    </div>
  );
}
