// Keep recent interactive frames on the GPU, not a long queue of old poses.
// Two submissions allow the CPU and GPU to overlap on a faster machine.
export function createFrameBudget(gl, limit=2) {
  const pending=[];
  let disabled=false;
  return {
    ready() {
      while(pending.length) {
        const status=gl.clientWaitSync(pending[0],0,0);
        if(status===gl.TIMEOUT_EXPIRED) break;
        gl.deleteSync(pending.shift());
        if(status===gl.WAIT_FAILED) {
          for(const fence of pending.splice(0)) gl.deleteSync(fence);
          disabled=true;
        }
      }
      return pending.length<limit;
    },
    submit() {
      if(disabled||!gl.fenceSync) return;
      const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      if(fence) {
        pending.push(fence);
        gl.flush();
      }
    },
    reset() {
      // The old sync handles belong to the lost context.
      pending.length=0;
      disabled=false;
    },
  };
}
