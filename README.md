# LECLERC SUNSET LAP

A playable, browser-based 3D single-seater racing prototype set at a fictionalized Circuit of the Americas during golden hour. The car is driven in real time; speed, steering, braking, off-track contact, camera perspective, lap timing, and synthesized engine audio respond to player input. The scene uses native WebGL and has no package dependencies.

## Run locally

From this directory, start a static server:

```sh
python3 -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000).

## Controls

- **W / Up arrow:** throttle
- **S / Down arrow:** brake
- **A / D or arrow keys:** steer
- **Space:** handbrake
- **C:** cycle chase / close racing / cockpit camera
- **R:** reset car
- **P:** pause / resume
- **Sound:** toggle engine, tire, wind, and finish ambience from the HUD

Touch controls are shown on narrow screens.

Complete three laps to unlock the finish sequence and Abderrahman's personal letter reveal. The supplied New Year letter is included directly in the final chapter; no photograph or invented memory is displayed.
