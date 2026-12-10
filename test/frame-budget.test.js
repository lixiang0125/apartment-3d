import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFrameBudget } from '../src/frame-budget.js';

function testGpu() {
  const queue=[], deleted=[];
  const gl={
    SYNC_GPU_COMMANDS_COMPLETE:1,TIMEOUT_EXPIRED:2,WAIT_FAILED:3,ALREADY_SIGNALED:4,
    fenceSync(){const fence={status:gl.TIMEOUT_EXPIRED};queue.push(fence);return fence;},
    clientWaitSync(fence){return fence.status;},
    deleteSync(fence){deleted.push(fence);},
    flush(){},
  };
  return {gl,queue,deleted,budget:createFrameBudget(gl)};
}

test('keep at most two pending frames and release completed fences',()=>{
  const {gl,queue,deleted,budget}=testGpu();
  budget.submit();
  assert.equal(budget.ready(),true);
  budget.submit();
  assert.equal(budget.ready(),false);
  queue[0].status=gl.ALREADY_SIGNALED;
  assert.equal(budget.ready(),true);
  assert.deepEqual(deleted,[queue[0]]);
});

test('fall back to normal rendering when a GPU wait fails',()=>{
  const {gl,queue,deleted,budget}=testGpu();
  budget.submit();
  budget.submit();
  queue[0].status=gl.WAIT_FAILED;
  assert.equal(budget.ready(),true);
  assert.equal(deleted.length,2);
  budget.submit();
  assert.equal(queue.length,2);
  budget.reset();
  budget.submit();
  assert.equal(queue.length,3);
});
