import json
import os

import cv2
import numpy as np


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VIDEO = os.path.join(ROOT, "turn.mp4")
FRAMES_DIR = os.path.join(ROOT, "public", "frames")
REVIEW_DIR = os.path.join(ROOT, "frame-review")

# Angles follow the screen convention: right=0, down=90, left=180, up=270.
# These are observed gaze landmarks in the supplied clip, not invented head views.
ANCHORS = [
    (0, 225),
    (16, 270),
    (48, 315),
    (76, 360),
    (100, 405),
    (118, 450),
    (142, 495),
    (166, 540),
    (191, 585),
]
GAZE_ANCHORS = [
    {"frame": 0, "label": "looking at camera"},
    {"frame": 16, "label": "up"},
    {"frame": 48, "label": "up-right"},
    {"frame": 76, "label": "right"},
    {"frame": 100, "label": "down-right"},
    {"frame": 118, "label": "down"},
    {"frame": 142, "label": "down-left"},
    {"frame": 166, "label": "left"},
    {"frame": 191, "label": "returning to camera"},
]


def interpolate_angle(frame_index):
    for (left_frame, left_angle), (right_frame, right_angle) in zip(ANCHORS, ANCHORS[1:]):
        if left_frame <= frame_index <= right_frame:
            progress = (frame_index - left_frame) / (right_frame - left_frame)
            return (left_angle + (right_angle - left_angle) * progress) % 360
    return ANCHORS[-1][1] % 360


def make_contact_sheets(frames):
    os.makedirs(REVIEW_DIR, exist_ok=True)
    sample_frames = [(index, image) for index, image in enumerate(frames) if index % 2 == 0]
    columns, rows, cell_width, cell_height = 6, 4, 220, 196
    for page_index in range((len(sample_frames) + columns * rows - 1) // (columns * rows)):
        sheet = np.full((rows * cell_height, columns * cell_width, 3), 245, dtype=np.uint8)
        page = sample_frames[page_index * columns * rows:(page_index + 1) * columns * rows]
        for cell_index, (frame_number, image) in enumerate(page):
            crop = image[55:485, 365:915]
            tile = cv2.resize(crop, (cell_width, 172))
            tile = cv2.copyMakeBorder(tile, 24, 0, 0, 0, cv2.BORDER_CONSTANT, value=(245, 245, 245))
            cv2.putText(tile, f"FRAME {frame_number:03d}", (7, 17), cv2.FONT_HERSHEY_SIMPLEX, .48, (20, 20, 20), 1, cv2.LINE_AA)
            y = (cell_index // columns) * cell_height
            x = (cell_index % columns) * cell_width
            sheet[y:y + cell_height, x:x + cell_width] = tile
        path = os.path.join(REVIEW_DIR, f"contact-sheet-{page_index + 1}.jpg")
        cv2.imwrite(path, sheet, [cv2.IMWRITE_JPEG_QUALITY, 92])


def main():
    if not os.path.isfile(VIDEO):
        raise FileNotFoundError(f"Expected source video at {VIDEO}")

    video = cv2.VideoCapture(VIDEO)
    if not video.isOpened():
        raise RuntimeError(f"Could not open source video: {VIDEO}")

    fps = video.get(cv2.CAP_PROP_FPS)
    count = int(video.get(cv2.CAP_PROP_FRAME_COUNT))
    width = int(video.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(video.get(cv2.CAP_PROP_FRAME_HEIGHT))
    frames = []
    while True:
        ok, image = video.read()
        if not ok:
            break
        frames.append(image)
    video.release()
    if len(frames) != count:
        raise RuntimeError(f"Expected {count} video frames, decoded {len(frames)}")

    os.makedirs(FRAMES_DIR, exist_ok=True)
    manifest_frames = []
    for index, image in enumerate(frames):
        filename = f"frames/frame-{index:03d}.webp"
        output = os.path.join(ROOT, "public", filename.replace("/", os.sep))
        if not cv2.imwrite(output, image, [cv2.IMWRITE_WEBP_QUALITY, 92]):
            raise RuntimeError(f"Could not write {output}")
        manifest_frames.append({
            "file": filename,
            "sourceFrame": index,
            "angle": round(interpolate_angle(index), 3),
        })

    # Frame 4 is open-eyed and nearly straight-on in the contact sheets.
    center_path = os.path.join(ROOT, "public", "center.webp")
    cv2.imwrite(center_path, frames[4], [cv2.IMWRITE_WEBP_QUALITY, 94])

    # This pixel is sampled directly from the first source frame's upper-left.
    # RGB order is used by CSS and Canvas.
    blue, green, red = [int(value) for value in frames[0][8, 8]]
    background = f"#{red:02X}{green:02X}{blue:02X}"
    metadata = {
        "width": width,
        "height": height,
        "fps": fps,
        "frameCount": len(frames),
        "background": background,
        "centerFrame": 4,
        "sourceMotion": "Mostly frontal face with an eye-gaze loop; no full head rotation.",
        "gazeAnchors": GAZE_ANCHORS,
        "unavailableDirections": ["up-left"],
        "blinks": [[8, 14], [188, 191]],
        "frames": manifest_frames,
    }
    with open(os.path.join(ROOT, "public", "frames.json"), "w", encoding="utf-8") as file:
        json.dump(metadata, file, indent=2)
        file.write("\n")

    make_contact_sheets(frames)
    print(f"Decoded {len(frames)} frames at {fps:g} fps ({width}x{height}).")
    print(f"Background pixel: {background}; stills: {FRAMES_DIR}")
    print(f"Contact sheets: {REVIEW_DIR}")


if __name__ == "__main__":
    main()
