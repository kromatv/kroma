import fileRole from './rules/file-role.mjs';
import importBoundaries from './rules/import-boundaries.mjs';
import indexReexportsOnly from './rules/index-reexports-only.mjs';
import noBooleanFlagParam from './rules/no-boolean-flag-param.mjs';
import noCommentBanners from './rules/no-comment-banners.mjs';
import noConstructedContextValue from './rules/no-constructed-context-value.mjs';
import noDomElement from './rules/no-dom-element.mjs';
import noEmDashes from './rules/no-em-dashes.mjs';
import noModuleMutableBindings from './rules/no-module-mutable-bindings.mjs';
import noPhysicalSide from './rules/no-physical-side.mjs';
import noPlatformBranch from './rules/no-platform-branch.mjs';
import noNestedTemplates from './rules/no-nested-templates.mjs';
import noRawDesignValues from './rules/no-raw-design-values.mjs';
import noReactForwardRef from './rules/no-react-forward-ref.mjs';
import noReactNativeModal from './rules/no-react-native-modal.mjs';
import noRedundantJsdocTags from './rules/no-redundant-jsdoc-tags.mjs';
import noRelativeWorkspaceImports from './rules/no-relative-workspace-imports.mjs';
import noUnknownRecordAssertions from './rules/no-unknown-record-assertions.mjs';
import noUnresolvedColorTokens from './rules/no-unresolved-color-tokens.mjs';
import ownedTaskComments from './rules/owned-task-comments.mjs';
import reExportFrom from './rules/re-export-from.mjs';
import rowChildShrinks from './rules/row-child-shrinks.mjs';
import statedStyleOnAControl from './rules/stated-style-on-a-control.mjs';
import stylesBeforeConditions from './rules/styles-before-conditions.mjs';
import stylesReadInComponent from './rules/styles-read-in-component.mjs';
import useStatePair from './rules/use-state-pair.mjs';
import workletReadsAbove from './rules/worklet-reads-above.mjs';
import zodNonempty from './rules/zod-nonempty.mjs';

export default {
  meta: { name: 'kroma', version: '0.0.0' },
  rules: {
    'index-reexports-only': indexReexportsOnly,
    'no-nested-templates': noNestedTemplates,
    'no-platform-branch': noPlatformBranch,
    'no-physical-side': noPhysicalSide,
    'owned-task-comments': ownedTaskComments,
    'no-redundant-jsdoc-tags': noRedundantJsdocTags,
    'no-unknown-record-assertions': noUnknownRecordAssertions,
    'no-dom-element': noDomElement,
    'no-em-dashes': noEmDashes,
    'no-raw-design-values': noRawDesignValues,
    'no-unresolved-color-tokens': noUnresolvedColorTokens,
    'no-relative-workspace-imports': noRelativeWorkspaceImports,
    'no-module-mutable-bindings': noModuleMutableBindings,
    'no-react-forward-ref': noReactForwardRef,
    'no-react-native-modal': noReactNativeModal,
    'no-comment-banners': noCommentBanners,
    'no-constructed-context-value': noConstructedContextValue,
    're-export-from': reExportFrom,
    'row-child-shrinks': rowChildShrinks,
    'stated-style-on-a-control': statedStyleOnAControl,
    'styles-before-conditions': stylesBeforeConditions,
    'styles-read-in-component': stylesReadInComponent,
    'use-state-pair': useStatePair,
    'no-boolean-flag-param': noBooleanFlagParam,
    'worklet-reads-above': workletReadsAbove,
    'zod-nonempty': zodNonempty,
    'import-boundaries': importBoundaries,
    'file-role': fileRole,
  },
};
