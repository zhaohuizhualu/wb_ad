"""全站财务分析「新手分类导览」契约：分类介绍、子分组与白话解读。"""


def test_category_guides_cover_every_category_in_business_order():
    from app.domain.analysis_catalog import categories
    from app.domain.analysis_guides import category_guides

    guides = category_guides()
    assert [g["category"] for g in guides] == categories()
    for guide in guides:
        assert guide["title"], guide
        assert guide["question"], guide
        assert len(guide["intro"]) >= 20, guide
        assert len(guide["tip"]) >= 10, guide
        assert len(guide["groups"]) >= 2, guide
        assert guide["total"] == guide["ready"] + guide["planned"] > 0
        for group in guide["groups"]:
            assert group["name"] and group["desc"] and group["keys"]


def test_every_metric_belongs_to_exactly_one_guide_group_of_its_own_category():
    from app.domain.analysis_catalog import analysis_metrics, metric_by_key
    from app.domain.analysis_guides import category_guides

    all_keys = {m["key"] for m in analysis_metrics()}
    seen = []
    for guide in category_guides():
        for group in guide["groups"]:
            for key in group["keys"]:
                metric = metric_by_key(key)
                assert metric is not None, f"导览引用了不存在的指标 {key}"
                assert metric["category"] == guide["category"], (
                    f"{key} 属于 {metric['category']}，却放在 {guide['category']} 导览里"
                )
                seen.append(key)
    assert len(seen) == len(set(seen)), "导览中存在重复指标"
    assert set(seen) == all_keys, "导览未覆盖全部候选指标"


def test_every_metric_has_plain_language_explanation():
    from app.domain.analysis_catalog import analysis_metrics

    metrics = analysis_metrics()
    assert len(metrics) >= 45
    for metric in metrics:
        plain = metric.get("plain", "")
        assert 8 <= len(plain) <= 60, f"{metric['key']} 的白话解读长度不合适: {plain}"
        assert plain != metric["description"], f"{metric['key']} 的白话解读与专业定义重复"


def test_catalog_endpoint_exposes_guides_and_plain_explanations(client):
    body = client.get("/api/analysis/catalog").json()
    assert "guides" in body and len(body["guides"]) == 10
    assert body["guides"][0]["category"] == "规模"
    assert body["guides"][0]["groups"][0]["keys"]

    roe = next(m for m in body["metrics"] if m["key"] == "roe")
    assert roe["plain"]

    detail = client.get("/api/analysis/metric/roe").json()
    assert detail["metric"]["plain"] == roe["plain"]
