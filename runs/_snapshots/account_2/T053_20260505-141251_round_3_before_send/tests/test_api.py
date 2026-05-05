import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas import (
    GrayStrategyCreate,
    RuleCreate,
    RuleVersionCreate,
)
from app.services import (
    GrayStrategyService,
    RuleService,
    RuleVersionService,
)


class TestHealthEndpoints:
    def test_health(self, client: TestClient):
        response = client.get("/health")
        assert response.status_code == 200
        assert response.json() == {"ok": True}

    def test_ready(self, client: TestClient):
        response = client.get("/ready")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ready"
        assert "env" in data


class TestRuleEndpoints:
    def test_create_rule(self, client: TestClient, sample_rule_data: dict):
        response = client.post("/api/v1/rules", json=sample_rule_data)
        assert response.status_code == 201
        data = response.json()
        assert data["name"] == sample_rule_data["name"]
        assert data["status"] == "draft"

    def test_get_rule(self, client: TestClient, sample_rule_data: dict):
        create_response = client.post("/api/v1/rules", json=sample_rule_data)
        rule_id = create_response.json()["id"]

        get_response = client.get(f"/api/v1/rules/{rule_id}")
        assert get_response.status_code == 200
        assert get_response.json()["id"] == rule_id

    def test_get_rule_not_found(self, client: TestClient):
        response = client.get("/api/v1/rules/non-existent-id")
        assert response.status_code == 404
        data = response.json()
        assert data["error_code"] == "RULE_NOT_FOUND"

    def test_list_rules(self, client: TestClient):
        for i in range(3):
            client.post("/api/v1/rules", json={"name": f"规则 {i}"})

        response = client.get("/api/v1/rules?page=1&page_size=10")
        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 3
        assert len(data["items"]) == 3

    def test_update_rule(self, client: TestClient, sample_rule_data: dict):
        create_response = client.post("/api/v1/rules", json=sample_rule_data)
        rule_id = create_response.json()["id"]

        update_data = {"name": "更新后的规则名称", "status": "active"}
        update_response = client.put(f"/api/v1/rules/{rule_id}", json=update_data)

        assert update_response.status_code == 200
        assert update_response.json()["name"] == "更新后的规则名称"
        assert update_response.json()["status"] == "active"

    def test_delete_rule(self, client: TestClient, sample_rule_data: dict):
        create_response = client.post("/api/v1/rules", json=sample_rule_data)
        rule_id = create_response.json()["id"]

        delete_response = client.delete(f"/api/v1/rules/{rule_id}")
        assert delete_response.status_code == 204

        get_response = client.get(f"/api/v1/rules/{rule_id}")
        assert get_response.status_code == 404


class TestRuleVersionEndpoints:
    def test_create_version(
        self,
        client: TestClient,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        create_rule_response = client.post("/api/v1/rules", json=sample_rule_data)
        rule_id = create_rule_response.json()["id"]

        version_data = {
            "rule_id": rule_id,
            "content": sample_rule_content,
            "change_log": "初始版本",
        }
        response = client.post("/api/v1/rule-versions", json=version_data)

        assert response.status_code == 201
        data = response.json()
        assert data["version"] == 1
        assert data["status"] == "draft"

    def test_get_version(
        self,
        client: TestClient,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        create_rule_response = client.post("/api/v1/rules", json=sample_rule_data)
        rule_id = create_rule_response.json()["id"]

        version_data = {
            "rule_id": rule_id,
            "content": sample_rule_content,
        }
        create_version_response = client.post("/api/v1/rule-versions", json=version_data)
        version_id = create_version_response.json()["id"]

        get_response = client.get(f"/api/v1/rule-versions/{version_id}")
        assert get_response.status_code == 200
        assert get_response.json()["id"] == version_id

    def test_list_versions(
        self,
        client: TestClient,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        create_rule_response = client.post("/api/v1/rules", json=sample_rule_data)
        rule_id = create_rule_response.json()["id"]

        for i in range(3):
            content = {**sample_rule_content, "version_tag": f"v{i}"}
            client.post(
                "/api/v1/rule-versions",
                json={"rule_id": rule_id, "content": content},
            )

        response = client.get(f"/api/v1/rule-versions/rule/{rule_id}")
        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 3

    def test_publish_version(
        self,
        client: TestClient,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        create_rule_response = client.post("/api/v1/rules", json=sample_rule_data)
        rule_id = create_rule_response.json()["id"]

        version_data = {
            "rule_id": rule_id,
            "content": sample_rule_content,
        }
        create_version_response = client.post("/api/v1/rule-versions", json=version_data)
        version_id = create_version_response.json()["id"]

        publish_response = client.post(
            f"/api/v1/rule-versions/{version_id}/publish",
            json={"published_by": "test_user"},
        )

        assert publish_response.status_code == 200
        data = publish_response.json()
        assert data["status"] == "published"
        assert data["is_current"] is True

    def test_get_current_version(
        self,
        client: TestClient,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        create_rule_response = client.post("/api/v1/rules", json=sample_rule_data)
        rule_id = create_rule_response.json()["id"]

        version_data = {
            "rule_id": rule_id,
            "content": sample_rule_content,
        }
        create_version_response = client.post("/api/v1/rule-versions", json=version_data)
        version_id = create_version_response.json()["id"]

        client.post(
            f"/api/v1/rule-versions/{version_id}/publish",
            json={"published_by": "test_user"},
        )

        get_current_response = client.get(f"/api/v1/rule-versions/rule/{rule_id}/current")
        assert get_current_response.status_code == 200
        assert get_current_response.json()["id"] == version_id


class TestGrayStrategyEndpoints:
    def test_create_gray_strategy(
        self,
        client: TestClient,
        sample_rule_data: dict,
        sample_rule_content: dict,
        sample_gray_strategy_data: dict,
    ):
        create_rule_response = client.post("/api/v1/rules", json=sample_rule_data)
        rule_id = create_rule_response.json()["id"]

        version_data = {
            "rule_id": rule_id,
            "content": sample_rule_content,
        }
        create_version_response = client.post("/api/v1/rule-versions", json=version_data)
        version_id = create_version_response.json()["id"]

        strategy_data = {
            **sample_gray_strategy_data,
            "rule_id": rule_id,
            "rule_version_id": version_id,
        }
        response = client.post("/api/v1/gray-strategies", json=strategy_data)

        assert response.status_code == 201
        data = response.json()
        assert data["strategy_type"] == "percentage"
        assert data["status"] == "active"

    def test_get_gray_strategy(
        self,
        client: TestClient,
        sample_rule_data: dict,
        sample_rule_content: dict,
        sample_gray_strategy_data: dict,
    ):
        create_rule_response = client.post("/api/v1/rules", json=sample_rule_data)
        rule_id = create_rule_response.json()["id"]

        version_data = {
            "rule_id": rule_id,
            "content": sample_rule_content,
        }
        create_version_response = client.post("/api/v1/rule-versions", json=version_data)
        version_id = create_version_response.json()["id"]

        strategy_data = {
            **sample_gray_strategy_data,
            "rule_id": rule_id,
            "rule_version_id": version_id,
        }
        create_strategy_response = client.post("/api/v1/gray-strategies", json=strategy_data)
        strategy_id = create_strategy_response.json()["id"]

        get_response = client.get(f"/api/v1/gray-strategies/{strategy_id}")
        assert get_response.status_code == 200
        assert get_response.json()["id"] == strategy_id

    def test_pause_and_resume_strategy(
        self,
        client: TestClient,
        sample_rule_data: dict,
        sample_rule_content: dict,
        sample_gray_strategy_data: dict,
    ):
        create_rule_response = client.post("/api/v1/rules", json=sample_rule_data)
        rule_id = create_rule_response.json()["id"]

        version_data = {
            "rule_id": rule_id,
            "content": sample_rule_content,
        }
        create_version_response = client.post("/api/v1/rule-versions", json=version_data)
        version_id = create_version_response.json()["id"]

        strategy_data = {
            **sample_gray_strategy_data,
            "rule_id": rule_id,
            "rule_version_id": version_id,
        }
        create_strategy_response = client.post("/api/v1/gray-strategies", json=strategy_data)
        strategy_id = create_strategy_response.json()["id"]

        pause_response = client.post(f"/api/v1/gray-strategies/{strategy_id}/pause")
        assert pause_response.status_code == 200
        assert pause_response.json()["status"] == "paused"

        resume_response = client.post(f"/api/v1/gray-strategies/{strategy_id}/resume")
        assert resume_response.status_code == 200
        assert resume_response.json()["status"] == "active"

    def test_end_strategy(
        self,
        client: TestClient,
        sample_rule_data: dict,
        sample_rule_content: dict,
        sample_gray_strategy_data: dict,
    ):
        create_rule_response = client.post("/api/v1/rules", json=sample_rule_data)
        rule_id = create_rule_response.json()["id"]

        version_data = {
            "rule_id": rule_id,
            "content": sample_rule_content,
        }
        create_version_response = client.post("/api/v1/rule-versions", json=version_data)
        version_id = create_version_response.json()["id"]

        strategy_data = {
            **sample_gray_strategy_data,
            "rule_id": rule_id,
            "rule_version_id": version_id,
        }
        create_strategy_response = client.post("/api/v1/gray-strategies", json=strategy_data)
        strategy_id = create_strategy_response.json()["id"]

        end_response = client.post(f"/api/v1/gray-strategies/{strategy_id}/end")
        assert end_response.status_code == 200
        assert end_response.json()["status"] == "ended"


class TestEvaluateEndpoint:
    def test_evaluate_rule(
        self,
        client: TestClient,
        sample_rule_data: dict,
    ):
        create_rule_response = client.post("/api/v1/rules", json=sample_rule_data)
        rule_id = create_rule_response.json()["id"]

        rule_content = {
            "type": "condition_based",
            "logic": "all",
            "conditions": {
                "amount": {"$gt": 1000},
                "region": {"$in": ["CN-HK", "CN-MO"]},
            },
        }
        version_data = {
            "rule_id": rule_id,
            "content": rule_content,
        }
        create_version_response = client.post("/api/v1/rule-versions", json=version_data)
        version_id = create_version_response.json()["id"]

        client.post(
            f"/api/v1/rule-versions/{version_id}/publish",
            json={"published_by": "test_user"},
        )

        evaluate_data = {
            "rule_id": rule_id,
            "request_data": {
                "amount": 5000,
                "region": "CN-HK",
            },
        }
        response = client.post("/api/v1/evaluate", json=evaluate_data)

        assert response.status_code == 200
        data = response.json()
        assert data["rule_id"] == rule_id
        assert data["is_hit"] is True
        assert data["audit_id"] is not None

    def test_evaluate_rule_no_hit(
        self,
        client: TestClient,
        sample_rule_data: dict,
    ):
        create_rule_response = client.post("/api/v1/rules", json=sample_rule_data)
        rule_id = create_rule_response.json()["id"]

        rule_content = {
            "type": "condition_based",
            "logic": "all",
            "conditions": {
                "amount": {"$gt": 10000},
            },
        }
        version_data = {
            "rule_id": rule_id,
            "content": rule_content,
        }
        create_version_response = client.post("/api/v1/rule-versions", json=version_data)
        version_id = create_version_response.json()["id"]

        client.post(
            f"/api/v1/rule-versions/{version_id}/publish",
            json={"published_by": "test_user"},
        )

        evaluate_data = {
            "rule_id": rule_id,
            "request_data": {
                "amount": 5000,
            },
        }
        response = client.post("/api/v1/evaluate", json=evaluate_data)

        assert response.status_code == 200
        data = response.json()
        assert data["is_hit"] is False


class TestRollbackEndpoints:
    def test_check_rollback_feasibility(
        self,
        client: TestClient,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        create_rule_response = client.post("/api/v1/rules", json=sample_rule_data)
        rule_id = create_rule_response.json()["id"]

        version_data = {
            "rule_id": rule_id,
            "content": sample_rule_content,
        }
        create_version_response = client.post("/api/v1/rule-versions", json=version_data)
        version_id = create_version_response.json()["id"]

        response = client.get(
            f"/api/v1/rollback/check?rule_id={rule_id}&version_id={version_id}"
        )

        assert response.status_code == 200
        data = response.json()
        assert "can_rollback" in data
