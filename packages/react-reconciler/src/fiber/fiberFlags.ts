export type Flags = number;

export const NoFlags = 0b000000000;
export const Placement = 0b000000001;
export const Update = 0b000000010;
export const ChildDeletion = 0b000000100;

export const PassiveEffect = 0b000001000;
export const Ref = 0b000010000;

export const Visibility = 0b000100000;

// 捕获到 something
export const DidCapture = 0b001000000;

// unwind应该捕获、还未捕获到
export const ShouldCapture = 0b010000000;

export const MutationMask = Placement | Update | ChildDeletion | Ref | Visibility;
export const LayoutMask = Ref;

export const PassiveMask = PassiveEffect | ChildDeletion;

export const HostEffectMask = MutationMask | LayoutMask | PassiveMask | DidCapture;
