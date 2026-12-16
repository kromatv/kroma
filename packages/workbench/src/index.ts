// @kromatv/workbench: a component atelier, and the SDK for the stories it shows.
//
// A host mounts `Workbench` (or `defineWorkbench`); the sidebar, toolbar, panel
// and canvas frames are internal and deliberately not exported.

export type { ProviderSpec, WorkbenchDefinition } from './define';
export { defineWorkbench } from './define';
export type { DemoFile, DiscoveredDemo } from './discovery/demos';
export { attachDemos } from './discovery/demos';
export type { Control, ControlSpec, MatrixRow, ResolvedControl } from './story/derive';
export type { Context, GlobHost, Modules, PropDocs, Sources } from './discovery/discover';
export { discoverMetro, discoverVite } from './discovery/discover';
export type { Registry, StoryEntry } from './discovery/entry';
export { storyEntries, useStory } from './discovery/entry';
export type {
  HistoryCommit,
  HistoryEntry,
  HistoryRow,
  HistorySubject,
  KitHistory,
} from './history/history';
export type { LazyRegistry, Loaders, SourceLoaders } from './discovery/lazy';
export { indexVite } from './discovery/lazy';
export type { Block, Mark, Segment } from './mdx/markdown';
export { blocks, segments } from './mdx/markdown';
export { MDX_COMPONENTS, STORY_COMPONENTS } from './mdx/mdx.component';
export { DocFigure } from './mdx/mdx-blocks';
export type { Page, PageMeta, PageModule } from './page/page';
export { discoverPagesMetro, discoverPagesVite, orderPages, pageAt } from './page/page';
export { withPageHistory } from './history/page-history';
export type {
  PlayContext,
  PlayExpectation,
  PlayFunction,
  PlayStatus,
  PlayStep,
  PlayTranscript,
} from './play/play-types';
export type { PropDoc, PropSection } from './story/props';
export { RecentChanges } from './history/recent-changes.component';
export {
  attachTiers,
  GROUP_ORDER,
  matches,
  orderStories,
  slug,
  TIER_ORDER,
  tierFor,
} from './story/registry';
export type { Navigate, View, WorkbenchLocation, WorkbenchRouter } from './router/router';
export { memoryRouter, pathRouter, searchParamsRouter } from './router/router';
export type { PageRef, StorySource } from './history/source';
export type {
  ControlsRole,
  DemoDef,
  DocComponent,
  Scene,
  SceneDef,
  Story,
  StoryDef,
} from './story/story';
export { controlsRole, defineStory, story } from './story/story';
// The Scene/Do/Dont components themselves travel inside STORY_COMPONENTS; a
// bare `Scene` here would collide with the compiled scene's type above.
export type { StoryDocScope } from './mdx/story-blocks.component';
export { StoryDocContext } from './mdx/story-blocks.component';
export type { StoryCode, StoryCodes } from './discovery/story-code';
export type { StoryMdxModule } from './story/story-mdx';
export { storyFromMdx } from './story/story-mdx';
export type { Choice, ToolbarLens } from './toolbar/toolbar.component';
export type { WorkbenchProps } from './workbench.component';
export { Workbench } from './workbench.component';
