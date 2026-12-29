use std::path::Path;

/// What a work took: seconds on the clock and of the processor, the most memory
/// it held, and what it read, both in megabytes.
#[derive(Clone, Copy, Debug, Default)]
pub struct Cost {
    pub waited: f64,
    pub processor: f64,
    pub memory: f64,
    pub read: Option<f64>,
}

impl Cost {
    /// Of this process so far, `waited` apart.
    pub fn of_this_process(waited: f64) -> Self {
        Self {
            waited,
            processor: processor().unwrap_or(0.0),
            memory: told("/proc/self/status", "VmHWM:").unwrap_or(0.0) / 1024.0,
            read: told("/proc/self/io", "rchar:").map(|bytes| bytes / 1e6),
        }
    }

    pub fn line(&self) -> String {
        format!(
            "{} {} {} {}",
            self.waited,
            self.processor,
            self.memory,
            self.read.unwrap_or(-1.0)
        )
    }

    pub fn parsed(line: &str) -> Option<Self> {
        let numbers: Vec<f64> = line
            .split_whitespace()
            .filter_map(|number| number.parse().ok())
            .collect();
        let [waited, processor, memory, read] = numbers[..] else {
            return None;
        };
        Some(Self {
            waited,
            processor,
            memory,
            read: (read >= 0.0).then_some(read),
        })
    }
}

fn told(file: &str, name: &str) -> Option<f64> {
    let told = std::fs::read_to_string(Path::new(file)).ok()?;
    let line = told.lines().find_map(|line| line.strip_prefix(name))?;
    line.split_whitespace().next()?.parse().ok()
}

// The system adds what a thread took to its count when the thread gives way.
fn processor() -> Option<f64> {
    std::thread::yield_now();
    let told = std::fs::read_to_string("/proc/self/schedstat").ok()?;
    let alive: f64 = told.split_whitespace().next()?.parse().ok()?;
    Some(alive / 1e9)
}
