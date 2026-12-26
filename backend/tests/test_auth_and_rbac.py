from fastapi.testclient import TestClient


def test_operator_login_rbac_and_logout(client: TestClient):
    # 1. Login as desk_agent
    r_agent = client.post("/api/auth/login", json={"email": "agent@redeliver.in", "password": "redeliver123"})
    assert r_agent.status_code == 200
    assert r_agent.json()["role"] == "desk_agent"

    # /api/auth/me returns desk_agent from HttpOnly cookie
    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["email"] == "agent@redeliver.in"

    # desk_agent can read ops shipments, but CANNOT upsert brands (requires ops_lead)
    assert client.get("/api/ops/shipments").status_code == 200
    forbidden = client.post("/api/ops/brands", json={"name": "Wakefit"})
    assert forbidden.status_code == 403

    # 2. Login as ops_lead -> allowed to upsert brands
    r_lead = client.post("/api/auth/login", json={"email": "lead@redeliver.in", "password": "redeliver123"})
    assert r_lead.status_code == 200
    assert r_lead.json()["role"] == "ops_lead"
    allowed = client.post("/api/ops/brands", json={"name": "Wakefit"})
    assert allowed.status_code == 200
    assert allowed.json()["name"] == "Wakefit"

    # 3. Logout clears session
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").status_code == 401
