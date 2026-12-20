import type { FluidSettings } from "@/lib/fluid/engine";

export const SETTINGS: FluidSettings = {
  "palette": [
    "#14215c",
    "#0b1030",
    "#2f3f8f"
  ],
  "colorMode": "random",
  "colorSpeed": 2,
  "brightness": 1,
  "background": "#f3efe6",
  "transparent": false,
  "blend": "paint",
  "simResolution": 128,
  "dyeResolution": 1024,
  "densityDissipation": 0.25,
  "velocityDissipation": 0.5,
  "pressure": 0.8,
  "pressureIterations": 20,
  "curl": 14,
  "splatRadius": 0.3,
  "splatForce": 6000,
  "ambient": true,
  "path": "bursts",
  "emitters": 2,
  "ambientSpeed": 0.8,
  "ambientForce": 0.6,
  "cursor": "hover",
  "cursorIntensity": 1,
  "shading": true,
  "bloom": false,
  "bloomIntensity": 0.8,
  "bloomThreshold": 0.6,
  "bloomSoftKnee": 0.7,
  "sunrays": false,
  "sunraysWeight": 1,
  "maxDpr": 2
};
