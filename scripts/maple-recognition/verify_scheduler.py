from pathlib import Path
import contextlib
import io
from PIL import Image
from badge_match import FILES, rank_badge
with contextlib.redirect_stdout(io.StringIO()):
    from scheduler import actual, badges
expected = [
    ("파풀라투스", "카오스"), ("스우", "하드"), ("데미안", "하드"),
    ("가디언 엔젤 슬라임", "카오스"), ("루시드", "하드"), ("윌", "하드"),
    ("더스크", "카오스"), ("진 힐라", "노멀"), ("듄켈", "하드"),
    ("선택받은 세렌", "노멀"), ("감시자 칼로스", "이지"), ("최초의 대적자", "이지"),
]
assert actual == expected, actual
for level, filename in FILES.items():
    badge = Image.open(Path(__file__).resolve().parents[2] / "public/maple/difficulty-badges" / filename).convert("RGBA")
    scaled = badge.resize((83, 23), Image.Resampling.BILINEAR)
    background = Image.new("RGBA", (111, 41), (195, 200, 204, 255))
    background.alpha_composite(scaled, (14, 9))
    winner, runner_up = rank_badge(background.convert("RGB"), 55, 20, badges)[:2]
    assert winner[0] == level and winner[1] < runner_up[1], (level, winner, runner_up)
print("Original screenshot: 12/12 boss-difficulty pairs")
print("Resized reference badges on a mock background: 5/5")
