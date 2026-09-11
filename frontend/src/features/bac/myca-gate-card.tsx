import { ShieldCheck } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/feedback";
import { formatDate } from "@/lib/format";
import { daysFromToday } from "@/mock/clock";
import { MYCA_EXPIRY_WARNING_DAYS, MYCA_RULE_NOTE, mycaGate, mycaRequired } from "@/mock/modules/bac/rules";
import type { MycaRequest } from "@/mock/modules/bac/types";
import { SampleNote } from "./sample-note";

/** BAC-06: validity window, applicable scope and the gate result procurement checks. */
export function MycaGateCard({ request }: { request: MycaRequest }) {
  const gate = mycaGate(request);
  const issuance = request.issuance;
  const recorded = request.status === "issued_recorded" && issuance;
  const total = issuance ? Math.max(1, daysFromToday(issuance.validTo) - daysFromToday(issuance.validFrom)) : 1;
  const elapsed = issuance ? Math.min(total, Math.max(0, -daysFromToday(issuance.validFrom))) : 0;
  const remaining = issuance ? daysFromToday(issuance.validTo) : 0;

  return (
    <Card title="MYCA gate" description="Checked before this project's procurement may proceed." icon={ShieldCheck}>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <StatusBadge label={gate.label} tone={gate.tone} size="md" />
          <p className="text-sm text-slate-600">{gate.detail}</p>
        </div>
        {recorded ? (
          <div className="space-y-2">
            <ProgressBar
              value={elapsed}
              max={total}
              tone={remaining < 0 ? "danger" : remaining <= MYCA_EXPIRY_WARNING_DAYS ? "warning" : "success"}
              label={`Valid ${formatDate(issuance.validFrom)} – ${formatDate(issuance.validTo)}`}
            />
            <p className="text-xs text-slate-500">{remaining >= 0 ? `${remaining} days remaining` : `Expired ${-remaining} days ago`}</p>
          </div>
        ) : null}
        <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
          Applicability: <span className="font-medium">{mycaRequired(request.applicability) ? "MYCA required" : "MYCA not required"}</span>
          <SampleNote className="mt-1" note={MYCA_RULE_NOTE} />
        </div>
      </div>
    </Card>
  );
}
