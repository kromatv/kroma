//! What the server really costs the box.
//!
//! `kroma-server` spawns ffmpeg for every remux, storyboard, probe and subtitle
//! pass, and a child is a separate process: sampling our own pid alone reports
//! single-digit percent while the machine sits at 100%, which is exactly what
//! the dashboard showed through a transcode. Reading the whole tree is the only
//! honest answer to "is the server the thing eating this machine".
//!
//! Enumerating every process is the expensive half on a weak NAS, so the child
//! set is rediscovered every other time it is sampled: an ffmpeg lives for
//! minutes, and a few seconds of latency in noticing one costs nothing.

use std::collections::{HashMap, HashSet};

use sysinfo::{Pid, ProcessesToUpdate, System};

/// This process and its descendants, as one reading.
#[derive(Clone, Default)]
pub(super) struct Usage {
    /// Percent of the whole box, 0..100, for the tree together.
    pub cpu: f32,
    /// Percent of the whole box spent by the children alone: on this server that
    /// is ffmpeg, and it is the figure a transcode moves.
    pub children_cpu: f32,
    pub ram_bytes: u64,
    pub children: usize,
    /// Per-pid CPU percent, so a caller holding a child's pid (a live remux, say)
    /// can say what that one process is costing.
    pub by_pid: HashMap<u32, f32>,
}

impl Usage {
    fn of(root: Pid, readings: impl Iterator<Item = (Pid, f32, u64)>) -> Self {
        let mut usage = Self::default();
        for (pid, cpu, ram_bytes) in readings {
            usage.cpu = (usage.cpu + cpu).min(100.0);
            usage.ram_bytes += ram_bytes;
            if pid != root {
                usage.children += 1;
                usage.children_cpu = (usage.children_cpu + cpu).min(100.0);
            }
            usage.by_pid.insert(pid.as_u32(), cpu);
        }
        usage
    }
}

pub(super) struct Tree {
    root: Option<Pid>,
    members: Vec<Pid>,
    walk_next: bool,
}

impl Tree {
    pub(super) fn new() -> Self {
        Self {
            root: sysinfo::get_current_pid().ok(),
            members: Vec::new(),
            walk_next: true,
        }
    }

    /// Refresh and total the tree. `cores` normalizes sysinfo's per-core
    /// percentage onto the whole box.
    pub(super) fn sample(&mut self, sys: &mut System, cores: f32) -> Usage {
        let Some(root) = self.root else {
            return Usage::default();
        };
        let walks = self.walk_next;
        if walks {
            sys.refresh_processes(ProcessesToUpdate::All, true);
            self.members = descendants(sys, root);
        } else {
            sys.refresh_processes(ProcessesToUpdate::Some(&self.members), true);
        }
        // A member that has gone means the set has moved, and on this server a
        // remux ending is usually another one starting: walk again next time
        // rather than every other time.
        let one_is_gone = self.members.iter().any(|pid| sys.process(*pid).is_none());
        self.walk_next = !walks || one_is_gone;
        let alive = self
            .members
            .iter()
            .filter_map(|pid| Some((*pid, sys.process(*pid)?)));
        Usage::of(
            root,
            alive.map(|(pid, process)| {
                (
                    pid,
                    share_of_box(process.cpu_usage(), cores),
                    process.memory(),
                )
            }),
        )
    }
}

fn share_of_box(cpu: f32, cores: f32) -> f32 {
    (cpu / cores).clamp(0.0, 100.0)
}

// Breadth-first over the parent links, so a grandchild (ffmpeg under a shell)
// counts too. Guarded against a parent cycle a wrapped pid could produce.
fn descendants(sys: &System, root: Pid) -> Vec<Pid> {
    let mut children: HashMap<Pid, Vec<Pid>> = HashMap::new();
    for (pid, proc) in sys.processes() {
        if let Some(parent) = proc.parent() {
            children.entry(parent).or_default().push(*pid);
        }
    }
    let mut seen = HashSet::from([root]);
    let mut out = vec![root];
    let mut queue = vec![root];
    while let Some(pid) = queue.pop() {
        let born = children.get(&pid).into_iter().flatten().copied();
        let unseen: Vec<Pid> = born.filter(|child| seen.insert(*child)).collect();
        out.extend(&unseen);
        queue.extend(unseen);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_child_is_counted_from_the_first_look_and_no_more_once_it_has_gone() {
        let mut sys = System::new();
        let mut tree = Tree::new();
        let mut child = std::process::Command::new("sleep")
            .arg("30")
            .spawn()
            .unwrap();

        let with_it = tree.sample(&mut sys, 1.0);
        let walks_after_a_walk = tree.walk_next;
        child.kill().unwrap();
        child.wait().unwrap();
        let without = tree.sample(&mut sys, 1.0);

        assert!(with_it.by_pid.contains_key(&child.id()) && with_it.ram_bytes > 0);
        assert!(!walks_after_a_walk);
        assert!(!without.by_pid.contains_key(&child.id()));
        assert!(tree.walk_next);
    }

    #[test]
    fn a_tree_is_walked_every_other_time() {
        let mut sys = System::new();
        let nobody = Pid::from_u32(u32::MAX);
        let mut tree = Tree {
            root: Some(nobody),
            members: Vec::new(),
            walk_next: false,
        };

        tree.sample(&mut sys, 1.0);

        assert!(tree.walk_next && tree.members.is_empty());
    }

    #[test]
    fn a_reading_totals_the_tree_and_its_children_and_never_claims_more_than_the_box() {
        let [server, ffmpeg, other] = [1, 2, 3].map(Pid::from_u32);
        let calm = [(server, 10.0, 100), (ffmpeg, 30.0, 40), (other, 20.0, 2)];
        let busy = [(server, 10.0, 100), (ffmpeg, 80.0, 40), (other, 60.0, 2)];

        let calm = Usage::of(server, calm.into_iter());
        let busy = Usage::of(server, busy.into_iter());

        assert_eq!(
            (calm.cpu, calm.children_cpu, calm.children, calm.ram_bytes),
            (60.0, 50.0, 2, 142)
        );
        assert_eq!(
            calm.by_pid,
            HashMap::from([(1, 10.0), (2, 30.0), (3, 20.0)])
        );
        assert_eq!((busy.cpu, busy.children_cpu), (100.0, 100.0));
    }

    #[test]
    fn a_process_that_fills_one_core_of_four_costs_a_quarter_of_the_box() {
        assert_eq!(
            [100.0, 400.0, 900.0].map(|cpu| share_of_box(cpu, 4.0)),
            [25.0, 100.0, 100.0]
        );
    }

    #[test]
    fn a_host_that_will_not_name_our_pid_reports_nothing_rather_than_guessing() {
        let mut tree = Tree {
            root: None,
            members: Vec::new(),
            walk_next: true,
        };

        let usage = tree.sample(&mut System::new(), 4.0);

        assert_eq!((usage.cpu, usage.children, usage.ram_bytes), (0.0, 0, 0));
    }
}
