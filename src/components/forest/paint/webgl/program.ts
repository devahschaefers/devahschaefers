// Compiling the canopy's shaders. The shaders live in shaders/*.glsl and come
// in as text (Vite's ?raw); the maths they share (distance to curves,
// winding, pen coverage) is in files of its own, pulled in by a line
//
//   #include "curves.glsl"
//
// which `withIncludes` replaces with that file's text before compiling.
// Nothing else is preprocessed.

import curves from './shaders/curves.glsl?raw';
import pen from './shaders/pen.glsl?raw';
import winding from './shaders/winding.glsl?raw';

const INCLUDES: Record<string, string> = { 'curves.glsl': curves, 'winding.glsl': winding, 'pen.glsl': pen };

/** The shader's text with each #include "name" line replaced by that file. */
export function withIncludes(source: string): string {
  return source.replace(/^#include "([\w.-]+)"$/gm, (_, name: string) => {
    const text = INCLUDES[name];
    if (text === undefined) throw new Error(`forest shader: no include ${name}`);
    return text;
  });
}

/** Compile and link a program from vertex and fragment sources (includes resolved). */
export function compileProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, withIncludes(source)); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('forest shader: ' + gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('forest shader link: ' + gl.getProgramInfoLog(program));
  return program;
}

/** The program's uniform locations, by name. */
export function uniformsOf<K extends string>(gl: WebGL2RenderingContext, program: WebGLProgram, names: readonly K[]): Record<K, WebGLUniformLocation | null> {
  return Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)])) as Record<K, WebGLUniformLocation | null>;
}
