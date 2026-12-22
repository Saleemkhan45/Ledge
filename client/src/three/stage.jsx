import { useThree } from "@react-three/fiber";
import { useEffect } from "react";

/** Reports when the scene can be shown, and when the graphics card gives up on it. */
export function Started({ onReady, onFail }) {
  const { gl, scene, camera, invalidate } = useThree();
  useEffect(() => {
    let live = true;
    const canvas = gl.domElement;
    const lost = () => live && onFail();
    canvas.addEventListener("webglcontextlost", lost);
    // Shaders compile in the background, so the page stays responsive on slower computers.
    gl.compileAsync(scene, camera).catch(() => {}).then(() => {
      if (!live) return;
      invalidate();
      onReady();
    });
    return () => {
      live = false;
      canvas.removeEventListener("webglcontextlost", lost);
    };
  }, [gl, scene, camera, invalidate, onReady, onFail]);
  return null;
}
