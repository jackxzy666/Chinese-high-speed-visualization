# Gesture & Posture Real-Media Test Fixtures Attribution

All files in this directory are genuine human video/image test fixtures used exclusively for automated & visual QA of the offline MediaPipe (`HandLandmarker` + `PoseLandmarker Lite`) vision sensing pipeline (`?visionVideo=` and `?visionFixture=`):

| File | Type & Size | Source | License | Test Role |
|---|---|---|---|---|
| `hand_wave_real.webm` | WebM 1080p, 5.2s (623.7 KB) | Wikimedia Commons [`File:HandWaveExample.webm`](https://commons.wikimedia.org/wiki/File:HandWaveExample.webm) (by User:NMu11er) | CC BY-SA 4.0 | Real live-action human hand waving (`HandLandmarker` video stream & swipe response) |
| `sign_hello_real.webm` | WebM real video (287.0 KB) | Wikimedia Commons (`File:"Hello"_in_Nigerian_sign_language.webm` / Armenian Sign Language hello) | CC BY-SA 4.0 | Real human upper-body + hand motion (concurrent `HandLandmarker` + `PoseLandmarker Lite`) |
| `open_palm.jpg` | Real photo JPEG (53.6 KB) | Google MediaPipe official sample assets (`storage.googleapis.com/mediapipe-assets/right_hands.jpg` / `mediapipe-tasks`) | Apache 2.0 | Ground-truth open palm trajectory fixtures (`scroll_down_up`, `multi_swipe`, `fist_lock` unlock) |
| `pointing_up.jpg` | Real photo JPEG (35.9 KB) | Google MediaPipe official sample (`storage.googleapis.com/mediapipe-tasks/gesture_recognizer/pointing_up.jpg`) | Apache 2.0 | Air cursor `POINT` verification |
| `victory.jpg` | Real photo JPEG (18.7 KB) | Google MediaPipe official sample (`storage.googleapis.com/mediapipe-tasks/gesture_recognizer/victory.jpg`) | Apache 2.0 | Act 3 CR400AF `VICTORY` wireframe toggle fixture (`victory_wireframe`) |
| `fist.jpg` | Real photo JPEG (69.7 KB) | Google MediaPipe official sample (`storage.googleapis.com/mediapipe-assets/fist.jpg`) | Apache 2.0 | Deliberate 1.3s fist lock fixture (`fist_lock`) |
| `pose.jpg` | Real photo JPEG (43.1 KB) | Google MediaPipe official sample (`storage.googleapis.com/mediapipe-assets/pose.jpg`) | Apache 2.0 | Upper-body shoulder span & parallax verification |
