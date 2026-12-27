"""
300-Sample Gold-Label Evaluation Harness for ReDeliver.
Usage:
    Live TMS Sandbox:
        python -m eval.run_eval --tms-api-key <KEY> [--dataset ../dataset/sample_conversations.jsonl] [--limit 20]
    Offline In-Process Benchmark (all 300 samples):
        python -m eval.run_eval --offline
"""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
from typing import Any

import httpx

DEFAULT_DATASET = Path(__file__).resolve().parents[2] / "dataset" / "sample_conversations.jsonl"
DEFAULT_TMS_URL = "https://d2fx6o52qv8n2b.cloudfront.net"
RESCUED_OUTCOMES = {"reattempt", "address_update", "prepaid"}


def _summarize(
    stats: Counter,
    by_lang: dict[str, Counter],
    by_reason: dict[str, Counter],
) -> dict[str, Any]:
    total = stats["total"]
    correct = stats["correct"]
    rescued = stats["rescued"]
    accuracy = round((correct / total) * 100, 2) if total else 0.0
    total_var_cost_inr = total * 1.5
    cost_per_rescue = round(total_var_cost_inr / rescued, 2) if rescued else None
    freight_saved_inr = round(rescued * 175.0, 2)

    return {
        "total": total,
        "correct": correct,
        "accuracy_pct": accuracy,
        "rescued": rescued,
        "estimated_cost_per_rescue_inr": cost_per_rescue,
        "estimated_freight_saved_inr": freight_saved_inr,
        "by_language": {
            k: {
                "correct": v["correct"],
                "total": v["total"],
                "accuracy_pct": round((v["correct"] / v["total"]) * 100, 2) if v["total"] else 0.0,
            }
            for k, v in sorted(by_lang.items())
        },
        "by_reason": {
            k: {
                "correct": v["correct"],
                "total": v["total"],
                "accuracy_pct": round((v["correct"] / v["total"]) * 100, 2) if v["total"] else 0.0,
            }
            for k, v in sorted(by_reason.items())
        },
    }


def run_evaluation_offline(dataset_path: Path, limit: int | None = None) -> dict[str, Any]:
    from fastapi.testclient import TestClient
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy.pool import StaticPool

    from app.api import customer_chat as customer_chat_api
    from app.api import eval as eval_api
    from app.db.models import Base
    from app.db.session import get_db
    from app.integrations.tms.client import TMSClient
    from app.main import app
    from app.services.conversation_service import ConversationService

    records = [
        json.loads(line)
        for line in dataset_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    if limit:
        records = records[:limit]

    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)

    current_record: dict[str, Any] = {}

    def tms_handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path == "/v1/ndr":
            return httpx.Response(200, json={
                "data": [{
                    "ndr_id": f"NDR_{current_record['conversation_id']}",
                    "awb": f"DLVEVAL{current_record['conversation_id']}",
                    "brand": current_record.get("brand", "Dellivery"),
                    "reason_code": current_record["reason_code"],
                    "status": "NDR",
                    "payment_mode": "COD",
                    "cod_amount": 799,
                    "customer": {
                        "name": f"Eval {current_record['conversation_id']}",
                        "phone": "+919876543210",
                        "preferred_language": current_record.get("language", "en"),
                    },
                }],
                "next_page": None,
            })
        if path.startswith("/v1/shipments/") and request.method == "GET":
            return httpx.Response(200, json={
                "awb": f"DLVEVAL{current_record['conversation_id']}",
                "brand": current_record.get("brand", "Dellivery"),
                "status": "NDR",
                "payment_mode": "COD",
                "cod_amount": 799,
                "address": {"city": current_record.get("city", "Bengaluru")},
            })
        if path.startswith("/v1/pincodes/"):
            pin = path.rsplit("/", 1)[-1]
            return httpx.Response(200, json={"pincode": pin, "valid": True, "serviceable": True})
        return httpx.Response(200, json={"status": "ok"})

    mock_tms = TMSClient(base_url="https://sandbox.example", transport=httpx.MockTransport(tms_handler))
    orig_eval_svc = eval_api.ConversationService
    orig_chat_svc = customer_chat_api.ConversationService
    eval_api.ConversationService = lambda: ConversationService(tms_client=mock_tms)
    customer_chat_api.ConversationService = lambda: ConversationService(tms_client=mock_tms)

    db = TestingSessionLocal()
    app.dependency_overrides[get_db] = lambda: db

    stats: Counter = Counter()
    by_lang: dict[str, Counter] = defaultdict(Counter)
    by_reason: dict[str, Counter] = defaultdict(Counter)

    try:
        with TestClient(app) as client:
            for rec in records:
                current_record = rec
                awb = f"DLVEVAL{rec['conversation_id']}"
                reason = rec["reason_code"]
                lang = rec["language"]
                turns = rec.get("customer_turns", [])
                gold_action = rec["gold"]["action"]

                start_resp = client.post("/api/eval/conversations", json={"awb": awb, "tms_api_key": "eval_key"})
                start_resp.raise_for_status()
                conv_id = start_resp.json()["conversation_id"]

                for turn in turns:
                    text = turn["text"] if isinstance(turn, dict) else str(turn)
                    msg_resp = client.post(f"/api/eval/conversations/{conv_id}/messages", json={"text": text})
                    msg_resp.raise_for_status()

                conv_resp = client.get(f"/api/conversations/{conv_id}")
                conv_resp.raise_for_status()
                predicted = conv_resp.json().get("outcome")

                stats["total"] += 1
                by_lang[lang]["total"] += 1
                by_reason[reason]["total"] += 1
                if predicted in RESCUED_OUTCOMES:
                    stats["rescued"] += 1
                if predicted == gold_action:
                    stats["correct"] += 1
                    by_lang[lang]["correct"] += 1
                    by_reason[reason]["correct"] += 1
    finally:
        app.dependency_overrides.clear()
        eval_api.ConversationService = orig_eval_svc
        customer_chat_api.ConversationService = orig_chat_svc
        db.close()
        Base.metadata.drop_all(bind=engine)

    summary = _summarize(stats, by_lang, by_reason)
    print(json.dumps(summary, indent=2))
    return summary


def run_evaluation(
    dataset_path: Path,
    base_url: str,
    tms_api_key: str,
    tms_base_url: str = DEFAULT_TMS_URL,
    limit: int | None = None,
) -> dict:
    records = [
        json.loads(line)
        for line in dataset_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    if limit:
        records = records[:limit]

    stats = Counter()
    by_lang: dict[str, Counter] = defaultdict(Counter)
    by_reason: dict[str, Counter] = defaultdict(Counter)

    with (
        httpx.Client(base_url=base_url.rstrip("/"), timeout=120.0) as app_client,
        httpx.Client(base_url=tms_base_url.rstrip("/"), timeout=30.0) as tms_client,
    ):
        for idx, rec in enumerate(records, start=1):
            reason = rec["reason_code"]
            lang = rec["language"]
            turns = rec.get("customer_turns", [])
            gold_action = rec["gold"]["action"]

            seed_resp = tms_client.post(
                "/v1/sandbox/ndr",
                headers={"Authorization": f"Bearer {tms_api_key}"},
                json={
                    "reason_code": reason,
                    "language": lang,
                    "customer_name": f"Eval {rec['conversation_id']}",
                },
            )
            seed_resp.raise_for_status()
            awb = seed_resp.json()["awb"]

            start_resp = app_client.post(
                "/api/eval/conversations",
                json={"awb": awb, "tms_api_key": tms_api_key},
            )
            start_resp.raise_for_status()
            conv_id = start_resp.json()["conversation_id"]

            for turn in turns:
                text = turn["text"] if isinstance(turn, dict) else str(turn)
                msg_resp = app_client.post(
                    f"/api/eval/conversations/{conv_id}/messages",
                    json={"text": text},
                )
                msg_resp.raise_for_status()

            conv_resp = app_client.get(f"/api/conversations/{conv_id}")
            conv_resp.raise_for_status()
            predicted = conv_resp.json().get("outcome")

            stats["total"] += 1
            by_lang[lang]["total"] += 1
            by_reason[reason]["total"] += 1
            if predicted in RESCUED_OUTCOMES:
                stats["rescued"] += 1
            if predicted == gold_action:
                stats["correct"] += 1
                by_lang[lang]["correct"] += 1
                by_reason[reason]["correct"] += 1
            else:
                print(f"MISMATCH {rec['conversation_id']} ({lang}/{reason}): gold={gold_action}, pred={predicted}, turns={turns}")

            if idx % 25 == 0:
                print(f"Processed {idx}/{len(records)}...")

    summary = _summarize(stats, by_lang, by_reason)
    print(json.dumps(summary, indent=2))
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--dataset", default=DEFAULT_DATASET, type=Path)
    parser.add_argument("--base-url", default="http://localhost:8000")
    parser.add_argument("--tms-base-url", default=DEFAULT_TMS_URL)
    parser.add_argument("--tms-api-key", default="")
    parser.add_argument("--offline", action="store_true")
    parser.add_argument("--limit", type=int, default=None)
    args = parser.parse_args()
    if args.offline:
        run_evaluation_offline(args.dataset, args.limit)
    else:
        if not args.tms_api_key:
            parser.error("--tms-api-key is required unless --offline is specified")
        run_evaluation(args.dataset, args.base_url, args.tms_api_key, args.tms_base_url, args.limit)
