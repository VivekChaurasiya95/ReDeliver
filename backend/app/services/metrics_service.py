from collections import Counter, defaultdict
from datetime import datetime
from statistics import median
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import Action, Conversation, Shipment
from app.domain.enums import Outcome


class MetricsService:
    def compute_metrics(
        self,
        db: Session,
        *,
        from_date: datetime | None = None,
        to_date: datetime | None = None,
        brand: str | None = None,
    ) -> dict[str, Any]:
        ship_stmt = select(Shipment)
        conv_stmt = (
            select(Conversation, Shipment.reason_code)
            .join(Shipment, Conversation.shipment_id == Shipment.id)
        )
        act_stmt = (
            select(Action)
            .join(Shipment, Action.shipment_id == Shipment.id)
        )

        if brand:
            ship_stmt = ship_stmt.where(Shipment.brand_name == brand)
            conv_stmt = conv_stmt.where(Shipment.brand_name == brand)
            act_stmt = act_stmt.where(Shipment.brand_name == brand)
        if from_date:
            ship_stmt = ship_stmt.where(Shipment.created_at >= from_date)
            conv_stmt = conv_stmt.where(Conversation.created_at >= from_date)
            act_stmt = act_stmt.where(Action.created_at >= from_date)
        if to_date:
            ship_stmt = ship_stmt.where(Shipment.created_at <= to_date)
            conv_stmt = conv_stmt.where(Conversation.created_at <= to_date)
            act_stmt = act_stmt.where(Action.created_at <= to_date)

        total_shipments = db.execute(select(func.count()).select_from(ship_stmt.subquery())).scalar_one()
        conv_rows = db.execute(conv_stmt).all()
        actions = db.execute(act_stmt).scalars().all()

        conversations = [row[0] for row in conv_rows]
        contacted = len(conversations)
        resolved_convs = [c for c in conversations if c.resolved_at is not None]
        resolved = len(resolved_convs)

        rescued_outcomes = {
            Outcome.REATTEMPT.value,
            Outcome.ADDRESS_UPDATE.value,
            Outcome.PREPAID.value,
        }
        rescued = sum(1 for c in conversations if c.outcome in rescued_outcomes)
        rto_count = sum(1 for c in conversations if c.outcome == Outcome.RTO.value)
        opted_out = sum(1 for c in conversations if c.opted_out_at is not None)
        human_takeover_count = sum(1 for c in conversations if c.human_takeover_at is not None)

        outcome_counts: Counter[str] = Counter()
        lang_stats: dict[str, dict[str, int]] = defaultdict(lambda: {"total": 0, "rescued": 0})
        reason_stats: dict[str, dict[str, int]] = defaultdict(lambda: {"total": 0, "rescued": 0})

        for conv, reason_code in conv_rows:
            if conv.outcome:
                outcome_counts[conv.outcome] += 1
            lang = conv.language or "en"
            lang_stats[lang]["total"] += 1
            reason_stats[reason_code]["total"] += 1
            if conv.outcome in rescued_outcomes:
                lang_stats[lang]["rescued"] += 1
                reason_stats[reason_code]["rescued"] += 1

        action_status_counts: Counter[str] = Counter(a.status for a in actions)

        ttr_minutes = [
            max(0.0, (c.resolved_at.replace(tzinfo=None) - c.created_at.replace(tzinfo=None)).total_seconds() / 60.0)
            for c in resolved_convs
            if c.resolved_at and c.created_at
        ]
        median_ttr = round(median(ttr_minutes), 2) if ttr_minutes else None

        no_reply_count = outcome_counts.get(Outcome.NO_REPLY.value, 0)
        engaged_count = max(0, contacted - no_reply_count)
        rescue_rate = round((rescued / contacted) * 100, 1) if contacted else 0.0
        engaged_rescue_rate = round((rescued / engaged_count) * 100, 1) if engaged_count else 0.0
        rto_rate = round((rto_count / contacted) * 100, 1) if contacted else 0.0

        total_var_cost_inr = contacted * 1.5
        cost_per_rescue = round(total_var_cost_inr / rescued, 2) if rescued else None
        # ₹175 midpoint of ₹150–₹200 two-way RTO freight saved per rescued shipment
        estimated_freight_saved_inr = round(rescued * 175.0, 2)

        return {
            "total_shipments": total_shipments,
            "contacted": contacted,
            "engaged_count": engaged_count,
            "resolved": resolved,
            "rescued": rescued,
            "rescue_rate_pct": rescue_rate,
            "engaged_rescue_rate_pct": engaged_rescue_rate,
            "rto_count": rto_count,
            "rto_rate_pct": rto_rate,
            "opted_out": opted_out,
            "human_takeover_count": human_takeover_count,
            "median_time_to_resolve_minutes": median_ttr,
            "estimated_cost_per_rescue_inr": cost_per_rescue,
            "estimated_freight_saved_inr": estimated_freight_saved_inr,
            "outcome_breakdown": dict(outcome_counts),
            "language_breakdown": [
                {
                    "language": k,
                    "total": v["total"],
                    "rescued": v["rescued"],
                    "rescue_rate_pct": round((v["rescued"] / v["total"]) * 100, 1) if v["total"] else 0.0,
                }
                for k, v in sorted(lang_stats.items(), key=lambda item: item[1]["total"], reverse=True)
            ],
            "reason_breakdown": [
                {
                    "reason_code": k,
                    "total": v["total"],
                    "rescued": v["rescued"],
                    "rescue_rate_pct": round((v["rescued"] / v["total"]) * 100, 1) if v["total"] else 0.0,
                }
                for k, v in sorted(reason_stats.items(), key=lambda item: item[1]["total"], reverse=True)
            ],
            "tms_action_health": {
                "total": len(actions),
                "succeeded": action_status_counts.get("SUCCEEDED", 0),
                "reconciled": action_status_counts.get("RECONCILED", 0),
                "pending": action_status_counts.get("PENDING", 0),
                "unknown": action_status_counts.get("UNKNOWN", 0),
                "failed": action_status_counts.get("FAILED", 0),
            },
            "definitions": {
                "rescue_rate": "rescued (reattempt + address_update + prepaid) / contacted",
                "rto_rate": "rto / contacted",
                "median_time_to_resolve": "median(resolved_at - conversation.created_at) in minutes",
                "cost_per_rescue": "estimated variable messaging+AI cost / rescued",
            },
        }
