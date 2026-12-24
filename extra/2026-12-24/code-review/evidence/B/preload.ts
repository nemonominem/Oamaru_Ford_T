import { plugin } from 'bun';
import * as stub from '/home/user/review-scratch/B/three-stub.mjs';
plugin({ name: 'three-stub', setup(build) { build.module('three', () => ({ exports: { ...stub }, loader: 'object' })); } });
