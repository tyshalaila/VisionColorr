import re

import config

PATTERN = (r"id:\s*'(\w+)',\s*file:\s*'([\w.]+)',\s*answer:\s*'(\d+)',"
           r"\s*options:\s*\['(\d+)',\s*'(\d+)'\]")


def test_plate_bank_js_matches_backend():
    js = (config.FRONTEND_DIR / "js" / "plate-bank.js").read_text(encoding="utf-8")
    found = re.findall(PATTERN, js)
    assert len(found) == len(config.PLATE_BANK)
    for (pid, file, answer, o1, o2), plate in zip(found, config.PLATE_BANK):
        assert (pid, file, answer, [o1, o2]) == (plate["id"], plate["file"], plate["answer"], plate["options"])


def test_plate_files_exist():
    for plate in config.PLATE_BANK:
        assert (config.PLATES_DIR / plate["file"]).exists()
