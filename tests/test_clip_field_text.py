"""Self-check: verdict field clipping prefers sentence boundaries."""

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))

from judges.schemas import clip_field_text

# Sentence boundary preferred over hard mid-word cut.
long = (
    "The kinetic micro-generator cannot close the power gap. "
    "Replace it with a tiny battery and wireless charging case before building another prototype."
)
clipped = clip_field_text(long, 90)
assert clipped.endswith("."), clipped
assert "..." not in clipped, clipped
assert "power gap." in clipped, clipped

# Falls back to word boundary when no sentence end in the window.
mid = "abcdefghijklmnopqrstuvwxyz " * 5
wordy = clip_field_text(mid, 40)
assert wordy.endswith("..."), wordy
assert " " not in wordy[:-3] or wordy[:-3].endswith(tuple("abcdefghijklmnopqrstuvwxyz"))

# Short text unchanged.
assert clip_field_text("short", 40) == "short"

print("clip_field_text: ok")
