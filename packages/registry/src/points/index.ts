export { type Change, changesOf, compat } from './compat.ts';
export { type Expr, exprText, parseExpr, PRIMITIVES, type Primitive, refsOf } from './expr.ts';
export {
  Answers,
  CORE_DEFINER,
  Envelope,
  Field,
  MethodDef,
  PointContract,
  pointName,
  PointsFile,
  POINTS_SCHEMA_VERSION,
  splitPoint,
  TypeDef,
} from './file.ts';
export {
  definerFindings,
  type Finding,
  pinAgainstSource,
  pinFindings,
  releaseFindings,
} from './problems.ts';
export { slotLookup, slotPropsType } from './module-slots.ts';
export { fileProblems } from './validate.ts';
