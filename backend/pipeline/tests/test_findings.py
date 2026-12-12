"""Every number in the published findings must be the number at its source in data/web/."""

import json

import pytest

from app.core.config import REPO_ROOT
from pipeline.findings import at, build, val

WEB = REPO_ROOT / "data" / "web"
FINDINGS = WEB / "analysis" / "findings.json"


def test_val_rounds_and_keeps_integers_integral() -> None:
    assert val(80.24, "x", 0) == {"value": 80, "digits": 0, "source": "x"}
    assert val(0.1034, "x", 2)["value"] == 0.1


@pytest.mark.skipif(not FINDINGS.is_file(), reason="findings.json not built yet")
def test_published_numbers_match_their_sources() -> None:
    published = json.loads(FINDINGS.read_text())
    texts = json.loads((REPO_ROOT / "data" / "content" / "findings-text.json").read_text())

    rebuilt = build(WEB, texts)

    # the committed file is exactly what the current data/web/ gives
    assert rebuilt == published
    items = [
        i for group in ("findings", "questions", "limits", "answers") for i in published[group]
    ]
    for finding in items:
        for name, item in finding["values"].items():
            # a bare "file#key" source is a direct read; others describe a derivation, which
            # the rebuild comparison above already covers
            source = item["source"]
            if " " not in source and item["digits"] is not None:
                assert round(at(WEB, source), item["digits"]) == pytest.approx(item["value"]), name
