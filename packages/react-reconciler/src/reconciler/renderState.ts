let didReceiveUpdate = false;

export function markWipReceivedUpdate() {
  didReceiveUpdate = true;
}

export function resetWipReceivedUpdate() {
  didReceiveUpdate = false;
}

export function didReceiveUpdateFlag() {
  return didReceiveUpdate;
}
