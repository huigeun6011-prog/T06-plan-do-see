from PIL import Image
import numpy as np

FILES = {
    "이지": "easy.png.PNG",
    "노멀": "normal.PNG",
    "하드": "hard.PNG",
    "카오스": "chaos.PNG",
    "익스트림": "extreme.PNG",
}

def load_badges(folder):
    samples = {}
    for level, filename in FILES.items():
        badge = Image.open(folder / filename).convert("RGBA")
        pixels = np.asarray(badge, dtype=np.float32)
        samples[level] = (pixels[:, :, :3], pixels[:, :, 3] / 255)
    return samples

def rank_badge(image, center_x, center_y, references):
    distances = dict.fromkeys(references, float("inf"))
    for width in (81, 83, 85):
        for height in (21, 23, 25):
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    x = center_x + dx - width // 2
                    y = center_y + dy - height // 2
                    crop = image.crop((x, y, x + width, y + height))
                    pixels = np.asarray(crop.resize((60, 18), Image.Resampling.BILINEAR), dtype=np.float32)
                    for level, (reference, alpha) in references.items():
                        by_pixel = np.mean((pixels - reference) ** 2, axis=2)
                        distance = np.sqrt(np.average(by_pixel, weights=alpha ** 2))
                        distances[level] = min(distances[level], float(distance))
    return sorted(distances.items(), key=lambda pair: pair[1])
