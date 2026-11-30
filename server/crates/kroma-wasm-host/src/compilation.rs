use wasmtime::{Config, Strategy};

/// How a host turns a component into machine code.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Compilation {
    /// Cranelift, optimising: the longer compile, for the component that runs
    /// fastest.
    Optimized,
    /// Winch, wasmtime's baseline compiler, for a component replaced on every
    /// save while its author waits: a fifth of the time, for slower code. It
    /// refuses what it does not implement, SIMD on an x86 CPU without AVX for
    /// one.
    Quick,
}

impl Compilation {
    pub(crate) fn config(self) -> Config {
        let mut config = Config::new();
        config.epoch_interruption(true);
        if self == Self::Quick {
            config.strategy(Strategy::Winch);
        }
        config
    }

    pub(crate) fn name(self) -> &'static str {
        match self {
            Self::Optimized => "optimized",
            Self::Quick => "quick",
        }
    }
}
