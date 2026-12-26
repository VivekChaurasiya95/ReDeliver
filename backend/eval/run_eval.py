"""
300-Sample Gold-Label Evaluation Harness for ReDeliver.
Usage:
    python -m eval.run_eval --tms-api-key <KEY> [--dataset ../dataset/sample_conversations.jsonl] [--limit 20]
"""
import argparse
import json
from collections import Counter, defaultdict
from pathlib import Path

import httpx

DEFAULT_DATASET = Path(__file__).resolve().parents[2] / "dataset" / "sample_conversations.jsonl"
DEFAULT_TMS_URL = "https://d2fx6o52qv8n2b.cloudfront.net"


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

            # Seed a matching NDR in the TMS sandbox for this test case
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

            ops_resp = app_client.get(f"/api/ops/conversations/{conv_id}")
            ops_resp.raise_for_status()
            predicted = ops_resp.json().get("outcome")

            stats["total"] += 1
            by_lang[lang]["total"] += 1
            by_reason[reason]["total"] += 1
            if predicted == gold_action:
                stats["correct"] += 1
                by_lang[lang]["correct"] += 1
                by_reason[reason]["correct"] += 1
            else:
                print(f"MISMATCH {rec['conversation_id']} ({lang}/{reason}): gold={gold_action}, pred={predicted}, turns={turns}")

            if idx % 25 == 0:
                print(f"Processed {idx}/{len(records)}...")

    total = stats["total"]
    accuracy = round((stats["correct"] / total) * 100, 2) if total else 0.0
    summary = {
        "total": total,
        "correct": stats["correct"],
        "accuracy_pct": accuracy,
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
    print(json.dumps(summary, indent=2))
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--dataset", default=DEFAULT_DATASET, type=Path)
    parser.add_argument("--base-url", default="http://localhost:8000")
    parser.add_argument("--tms-base-url", default=DEFAULT_TMS_URL)
    parser.add_argument("--tms-api-key", required=True)
    parser.add_argument("--limit", type=int, default=None)
    args = parser.parse_args()
    run_evaluation(args.dataset, args.base_url, args.tms_api_key, args.tms_base_url, args.limit)
