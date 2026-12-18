// A custom scene that throws while rendering is replaced by its stock fallback, so one bad scene never fails a render.
import React from "react";

export class SceneGuard extends React.Component<{ name: string; fallback: React.ReactNode; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.warn(`[video-kit] custom scene "${this.props.name}" failed (${String((e as Error)?.message ?? e).split("\n")[0]}); drawn as its fallback`);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
