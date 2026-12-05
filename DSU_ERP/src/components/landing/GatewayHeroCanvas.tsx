'use client';

import { useEffect, useRef, useState } from 'react';

const VERTEX_SHADER = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;
  varying vec2 vUv;

  uniform sampler2D uTex;
  uniform vec2 uResolution;
  uniform float uImageAspect;
  uniform float uTime;
  uniform float uScroll;
  uniform vec2 uPointer;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  vec2 coverUv(vec2 uv, float viewAspect, float imgAspect) {
    vec2 c = uv - 0.5;
    if (viewAspect > imgAspect) {
      c.y *= imgAspect / viewAspect;
    } else {
      c.x *= viewAspect / imgAspect;
    }
    return c + 0.5;
  }

  void main() {
    float viewAspect = uResolution.x / max(1.0, uResolution.y);
    vec2 baseUv = coverUv(vUv, viewAspect, uImageAspect);

    // Gentle scroll push-in toward the central campus sunset corridor (0.5, 0.42)
    vec2 focus = vec2(0.5, 0.42);
    float zoom = 1.0 + uScroll * 0.16;
    vec2 uv = focus + (baseUv - focus) / zoom;
    uv += uPointer * vec2(-0.008, 0.005) / zoom;
    uv = clamp(uv, 0.001, 0.999);

    vec3 col = texture2D(uTex, uv).rgb;

    // Animated golden sunbeams radiating softly through the central twin-tower gap
    vec2 sunPos = vec2(0.5, 0.39);
    vec2 d = uv - sunPos;
    float dist = length(d);
    float angle = atan(d.y, d.x);

    float rayWave =
      sin(angle * 11.0 + uTime * 0.35) * 0.5 +
      sin(angle * 23.0 - uTime * 0.25) * 0.3 +
      cos(angle * 7.0 + uTime * 0.18) * 0.2;
    float rayMask = smoothstep(-0.2, 1.0, rayWave) * exp(-dist * 3.1);
    float centralPulse = 0.85 + 0.15 * sin(uTime * 0.9);
    float coreGlow = exp(-dist * 5.2) * 0.18 * centralPulse;

    // Drifting upper sky warm cloud shimmer
    float skyMask = smoothstep(0.38, 0.88, uv.y);
    float drift = noise(vec2(uv.x * 3.2 - uTime * 0.035, uv.y * 2.4 + uTime * 0.015));
    float cloudGlow = drift * skyMask * 0.08;

    col += vec3(1.0, 0.64, 0.24) * (rayMask * 0.11 + coreGlow);
    col += vec3(0.95, 0.48, 0.28) * cloudGlow;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function GatewayHeroCanvas({ scrollProgress }: { scrollProgress: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const scrollRef = useRef(0);
  const pointerTargetRef = useRef({ x: 0, y: 0 });
  const pointerSmoothRef = useRef({ x: 0, y: 0 });

  scrollRef.current = scrollProgress;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'high-performance' });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(prog, 'aPos');
    const uTex = gl.getUniformLocation(prog, 'uTex');
    const uRes = gl.getUniformLocation(prog, 'uResolution');
    const uAspect = gl.getUniformLocation(prog, 'uImageAspect');
    const uTime = gl.getUniformLocation(prog, 'uTime');
    const uScroll = gl.getUniformLocation(prog, 'uScroll');
    const uPointer = gl.getUniformLocation(prog, 'uPointer');

    const tex = gl.createTexture();
    let texLoaded = false;
    let disposed = false;

    const img = new Image();
    img.src = '/assets/landing/photos/campus-sunset-gateway.webp';
    img.onload = () => {
      if (disposed || !tex) return;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      texLoaded = true;
      setReady(true);
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const onPointer = (e: PointerEvent) => {
      if (reducedMotion) return;
      pointerTargetRef.current.x = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      pointerTargetRef.current.y = -((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointer, { passive: true });
    resize();

    let rafId = 0;
    const start = performance.now();
    const render = (now: number) => {
      pointerSmoothRef.current.x += (pointerTargetRef.current.x - pointerSmoothRef.current.x) * 0.05;
      pointerSmoothRef.current.y += (pointerTargetRef.current.y - pointerSmoothRef.current.y) * 0.05;

      if (texLoaded) {
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(uTex, 0);
        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform1f(uAspect, 16 / 9);
        gl.uniform1f(uTime, reducedMotion ? 0 : (now - start) * 0.001);
        gl.uniform1f(uScroll, scrollRef.current);
        gl.uniform2f(uPointer, pointerSmoothRef.current.x, pointerSmoothRef.current.y);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointer);
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return (
    <div className="gw-hero-media" aria-hidden="true">
      {/* Instant SSR crisp photograph + fallback when WebGL is unavailable */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/assets/landing/photos/campus-sunset-gateway.webp"
        alt=""
        width={2048}
        height={1152}
        fetchPriority="high"
        className={`gw-hero-fallback ${ready ? 'is-hidden' : ''}`}
      />
      <canvas ref={canvasRef} className={`gw-hero-canvas ${ready ? 'is-ready' : ''}`} />
      <div className="gw-hero-scrim" />
    </div>
  );
}
