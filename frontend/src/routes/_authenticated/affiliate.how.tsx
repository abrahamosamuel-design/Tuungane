import { createFileRoute, Link } from "@tanstack/react-router";
import { Link2, Share2, MousePointer2, Eye, Wallet } from "lucide-react";
import { BackBar, GroupList } from "@/components/tg";

export const Route = createFileRoute("/_authenticated/affiliate/how")({
  staticData: { hideHeaderOnMobile: true, hideBottomNavOnMobile: true },
  head: () => ({ meta: [{ title: "How Promote & Earn works — Tuungane" }] }),
  component: HowItWorks,
});

const STEPS = [
  { icon: <Link2 className="h-[17px] w-[17px]" />, bg: "#E8590C", title: "Pick a product", body: "Browse products and services that providers pay to promote, and generate your own tracking link." },
  { icon: <Share2 className="h-[17px] w-[17px]" />, bg: "#7C3AED", title: "Share it", body: "Post the link on TikTok, Instagram, Facebook, X or WhatsApp — anywhere your audience is." },
  { icon: <MousePointer2 className="h-[17px] w-[17px]" />, bg: "#0369A1", title: "Earn per click", body: "Every person who opens your link is counted automatically, once per day, and you earn the product’s pay per click." },
  { icon: <Eye className="h-[17px] w-[17px]" />, bg: "#15803D", title: "Earn per view", body: "Add your post links on the link’s page. Our team checks the views and you earn the pay per view on verified views." },
  { icon: <Wallet className="h-[17px] w-[17px]" />, bg: "#0B1F3A", title: "Withdraw", body: "Cash out to MTN MoMo, Airtel Money or your bank from UGX 20,000. Payouts usually arrive within 24 hours." },
];

function HowItWorks() {
  return (
    <div className="min-h-screen bg-background pb-16">
      <div className="mx-auto max-w-2xl">
        <BackBar to="/affiliate" label="Promote & Earn" />
        <div className="px-4 pt-0.5"><h1 className="tg-title">How it works</h1></div>
        <GroupList className="mx-4 mt-4">
          {STEPS.map((s) => (
            <div key={s.title} className="tg-row items-start">
              <span className="mt-0.5 grid h-[30px] w-[30px] shrink-0 place-items-center rounded-lg text-white" style={{ background: s.bg }}>{s.icon}</span>
              <div>
                <div className="text-[16px] font-semibold">{s.title}</div>
                <div className="text-[14px] leading-relaxed text-muted-foreground">{s.body}</div>
              </div>
            </div>
          ))}
        </GroupList>
        <p className="mx-5 mt-3 text-[13px] leading-relaxed text-muted-foreground">
          Fake clicks, bought views or misleading posts aren’t paid and can get your account removed from the programme.
        </p>
        <div className="mx-4 mt-5 grid grid-cols-2 gap-2">
          <Link to="/affiliate" className="tg-btn">Browse products</Link>
          <Link to="/affiliate/sell" className="tg-btn-2">Promote mine</Link>
        </div>
      </div>
    </div>
  );
}
