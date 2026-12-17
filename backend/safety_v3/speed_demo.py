"""Two-line timing for a fixed, single-lane clip with an empty first frame."""
import cv2
import numpy as np


def measure(path, line_a, line_b, distance_m):
    cap = cv2.VideoCapture(str(path))
    try:
        fps = cap.get(cv2.CAP_PROP_FPS)
        ok, frame = cap.read()
        if not ok or not np.isfinite(fps) or fps <= 0:
            raise ValueError("视频无法读取或缺少帧率")
        if not 0 < line_a < line_b < frame.shape[0] or not 0 < distance_m < 1000:
            raise ValueError("请检查测速线和标定距离")
        background = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        kernel = np.ones((11, 11), np.uint8)
        start = previous = None
        index = 0
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            index += 1
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            # This scene has one light-coloured vehicle on dark asphalt.
            mask = (cv2.subtract(gray, background) > 45).astype(np.uint8)
            mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
            contours = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]
            candidates = [cv2.boundingRect(c) for c in contours
                          if cv2.contourArea(c) > 0.008 * gray.size]
            if len(candidates) != 1:
                start = previous = None
                continue
            x, y, w, h = candidates[0]
            front = y + h
            center = x + w / 2
            if previous:
                last, cx = previous
                delta = front - last
                if abs(cx - center) > w / 2 or not 0 < delta < gray.shape[0] / 5:
                    start = None
                elif last < line_a <= front:
                    start = (index - 1 + (line_a - last) / delta) / fps
                elif start is not None and last < line_b <= front:
                    end = (index - 1 + (line_b - last) / delta) / fps
                    speed = 3.6 * distance_m / (end - start)
                    cv2.rectangle(frame, (x, y), (x+w, y+h), (255, 210, 40), 2)
                    for line, name, t in [(line_a, "A", start), (line_b, "B", end)]:
                        cv2.line(frame, (0, line), (frame.shape[1], line), (60, 220, 255), 2)
                        cv2.putText(frame, f"{name}   {t:.3f} s", (frame.shape[1]-185, line-10),
                                    cv2.FONT_HERSHEY_SIMPLEX, .75, (60, 220, 255), 2, cv2.LINE_AA)
                    return frame, start, end, speed
            previous = front, center
        raise ValueError("未检测到连续通过两条线的单一目标")
    finally:
        cap.release()
