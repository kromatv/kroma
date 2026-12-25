// From parsed manifests, not the filesystem.

export interface Project {
  name: string;
  dir: string;
  manifest: string;
  version: string;
  deps: string[];
  ranges?: Record<string, string>;
  // `engines.server`, a semver range.
  serverRange?: string;
}

export interface Graph {
  projects: Project[];
  server?: Project;
}

export function byName(graph: Graph): Map<string, Project> {
  return new Map(graph.projects.map((p) => [p.name, p]));
}

export function dependents(graph: Graph): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const project of graph.projects) {
    for (const dep of project.deps) {
      const list = map.get(dep);
      if (list) {
        list.push(project.name);
      } else {
        map.set(dep, [project.name]);
      }
    }
  }
  return map;
}
