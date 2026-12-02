"""Render the approved Magic Balloon visual checkpoint as a silent MP4."""

import argparse
import math
from pathlib import Path
import subprocess

from PIL import Image, ImageDraw, ImageFont


LAYERS = Path(__file__).with_name("layers")
FONT_DIRECTORY = Path("/usr/share/fonts/truetype/dejavu")
FPS = 24
WIDTH, HEIGHT = 480, 780
CIRCLE_RESOLUTION = 626
INFLATION_STOPS = (0.27, 0.49, 0.73, 1.0)
DEFAULT_INHALE_SECONDS = 3
DEFAULT_EXHALE_SECONDS = 5
DEFAULT_MINUTES = 1
TRANSITION_SECONDS = 0.5
# Provisional until the release recording is final.
RELEASE_SECONDS = 1.6
RESAMPLE = Image.Resampling.LANCZOS
INK = "#244a46"
SECONDARY_INK = "#4e6964"


def load_layer(name):
    with Image.open(LAYERS / name) as image:
        return image.convert("RGBA").resize((CIRCLE_RESOLUTION, CIRCLE_RESOLUTION), RESAMPLE)


SKY = load_layer("01-watercolor-sky.png")
BOY = load_layer("02-fixed-boy-and-opening.png")
BALLOON = load_layer("03-balloon-coral.png")
BALLOON_BOUNDS = BALLOON.getbbox()
BALLOON = BALLOON.crop(BALLOON_BOUNDS)
MOUTH = (318 * CIRCLE_RESOLUTION / 627, 282 * CIRCLE_RESOLUTION / 627)
CIRCLE_MASK = Image.new("L", (CIRCLE_RESOLUTION * 2, CIRCLE_RESOLUTION * 2))
ImageDraw.Draw(CIRCLE_MASK).ellipse(
    (1, 1, CIRCLE_RESOLUTION * 2 - 2, CIRCLE_RESOLUTION * 2 - 2), fill=255,
)
CIRCLE_MASK = CIRCLE_MASK.resize(SKY.size, RESAMPLE)


def is_release_inhale(breath_index):
    """Breath indices start at zero. The fourth inhale and each third after it release."""
    return breath_index > 0 and breath_index % 3 == 0


def smoothstep(progress):
    return progress * progress * (3 - 2 * progress)


def cycle_seconds(inhale_seconds, exhale_seconds):
    return inhale_seconds + exhale_seconds + 2 * TRANSITION_SECONDS


def session_end_seconds(minutes, inhale_seconds, exhale_seconds):
    cycle = cycle_seconds(inhale_seconds, exhale_seconds)
    return math.ceil(minutes * 60 / cycle) * cycle


def phase_at(elapsed, inhale_seconds, exhale_seconds):
    breath_index, offset = divmod(elapsed, cycle_seconds(inhale_seconds, exhale_seconds))
    stage = int(breath_index) % 3
    start, end = INFLATION_STOPS[stage:stage + 2]
    if offset < inhale_seconds:
        size = start
        if is_release_inhale(breath_index):
            duration = min(RELEASE_SECONDS, inhale_seconds)
            release = smoothstep(min(offset / duration, 1))
            size = 1 + (start - 1) * release
        return size, offset / inhale_seconds, "Inhale", math.ceil(inhale_seconds - offset)

    exhale_start = inhale_seconds + TRANSITION_SECONDS
    if offset < exhale_start:
        return start, 1, None, None

    exhale_end = exhale_start + exhale_seconds
    if offset >= exhale_end:
        return end, 0, None, None

    progress = (offset - exhale_start) / exhale_seconds
    size = start + (end - start) * smoothstep(progress)
    return size, 1 - progress, "Exhale", math.ceil(exhale_end - offset)


def scenery(size, water):
    art = SKY.copy()
    # Match BreathingCircle: fill is progress on inhale and 1 - progress on exhale.
    surface = round(CIRCLE_RESOLUTION * (1 - water))
    if surface < CIRCLE_RESOLUTION:
        layer = Image.new("RGBA", art.size)
        draw = ImageDraw.Draw(layer)
        edge = CIRCLE_RESOLUTION - 1
        draw.rectangle((0, surface, edge, edge), fill=(112, 181, 190, 49))
        if surface > 0:
            draw.line((0, surface, edge, surface), fill=(218, 246, 245, 80), width=2)
        art.alpha_composite(layer)

    sprite = BALLOON.resize(
        (max(1, round(BALLOON.width * size)), max(1, round(BALLOON.height * size))), RESAMPLE,
    )
    position = tuple(
        round(anchor + (origin - anchor) * size)
        for anchor, origin in zip(MOUTH, BALLOON_BOUNDS)
    )
    art.alpha_composite(sprite, position)
    art.alpha_composite(BOY)
    art.putalpha(CIRCLE_MASK)
    return art


def centered(draw, text, position, size, fill=INK, face="DejaVuSans"):
    font = ImageFont.truetype(FONT_DIRECTORY / f"{face}.ttf", size)
    draw.text(position, text, font=font, fill=fill, anchor="mm")


def frame(elapsed, inhale_seconds, exhale_seconds, end):
    size, water, phase, count = phase_at(elapsed, inhale_seconds, exhale_seconds)
    image = Image.new("RGB", (WIDTH, HEIGHT), "#eef2e9")
    draw = ImageDraw.Draw(image)
    center, top, diameter = WIDTH // 2, 61, 338
    circle_top = top + 100
    circle_bottom = circle_top + diameter

    draw.ellipse((center - 12, top - 12, center + 12, top + 12), outline="#2f625a", width=3)
    centered(draw, "Breath Flow", (center, top + 32), 26, face="DejaVuSerif")
    centered(draw, "Magic Balloon", (center, top + 65), 15, SECONDARY_INK, "DejaVuSans-Bold")

    art = scenery(size, water).resize((diameter, diameter), RESAMPLE)
    image.paste(art, (center - diameter // 2, circle_top), art)
    if phase is not None:
        draw.rounded_rectangle(
            (center - 50, circle_top + 13, center + 50, circle_top + 43), radius=15, fill="#fcfcf5",
        )
        centered(draw, phase, (center, circle_top + 28), 14, face="DejaVuSans-Bold")
        draw.rounded_rectangle(
            (center - 21, circle_bottom - 44, center + 21, circle_bottom - 14),
            radius=15, fill="#fcfcf5",
        )
        centered(draw, str(count), (center, circle_bottom - 29), 16, face="DejaVuSans-Bold")
        cue = ("Breathe in gently through your nose" if phase == "Inhale"
               else "Breathe out softly through your mouth")
        centered(draw, cue, (center, circle_bottom + 29), 13, SECONDARY_INK)

    remaining = max(0, math.ceil(end - elapsed))
    centered(draw, f"{remaining // 60:02}:{remaining % 60:02}",
             (center, circle_bottom + 71), 24, face="DejaVuSans-Bold")
    centered(draw, "Time remaining", (center, circle_bottom + 95), 12, SECONDARY_INK)

    button_top = circle_bottom + 115
    for offset, label, width in [(-116, "Stop", 66), (0, "Pause", 144), (116, "Restart", 73)]:
        x = center + offset
        draw.rounded_rectangle(
            (x - width // 2, button_top, x + width // 2, button_top + 44),
            radius=12, fill="#214e49" if offset == 0 else "#fbfcf5", outline="#d8e1d6",
        )
        centered(draw, label, (x, button_top + 22), 13,
                 "#ffffff" if offset == 0 else INK, "DejaVuSans-Bold")

    progress_y = circle_bottom + 181
    draw.line((center - 134, progress_y, center + 134, progress_y), fill="#b9cec3", width=3)
    draw.line((center - 134, progress_y, center - 134 + round(268 * elapsed / end), progress_y),
              fill="#315e56", width=3)
    return image


def preview_duration(inhale_seconds, exhale_seconds):
    # Show three inflations, the release inhale, and the following exhale.
    return round(4 * cycle_seconds(inhale_seconds, exhale_seconds) + 1)


def render(output, inhale_seconds=DEFAULT_INHALE_SECONDS, exhale_seconds=DEFAULT_EXHALE_SECONDS,
           minutes=DEFAULT_MINUTES):
    end = session_end_seconds(minutes, inhale_seconds, exhale_seconds)
    seconds = min(end, preview_duration(inhale_seconds, exhale_seconds))
    command = [
        "ffmpeg", "-v", "error", "-n", "-f", "rawvideo", "-pixel_format", "rgb24",
        "-video_size", f"{WIDTH}x{HEIGHT}", "-framerate", str(FPS), "-i", "-",
        "-an", "-c:v", "libx264", "-threads", "2", "-preset", "fast", "-crf", "20",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(output),
    ]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        for index in range(round(seconds * FPS)):
            encoder.stdin.write(frame(index / FPS, inhale_seconds, exhale_seconds, end).tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("FFmpeg encoding failed")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--inhale", type=int, choices=range(2, 7), default=DEFAULT_INHALE_SECONDS)
    parser.add_argument("--exhale", type=int, choices=range(3, 13), default=DEFAULT_EXHALE_SECONDS)
    parser.add_argument("--minutes", type=int, default=DEFAULT_MINUTES, metavar="1–120")
    args = parser.parse_args()
    if not 1 <= args.minutes <= 120:
        parser.error("--minutes must be between 1 and 120")
    render(args.output, args.inhale, args.exhale, args.minutes)
