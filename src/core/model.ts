// Domain model (see GLOSSARY.md): what the snapshot holds and the site shows.

export interface Task {
  number: number;
  title: string;
  url: string;
}

export interface Project {
  repo: string;
  url: string;
  pitch: string;
  rules: string | null;
  tasks: Task[]; // open Tasks
}

export interface Snapshot {
  version: 3;
  generatedAt: string;
  projects: Project[];
}
