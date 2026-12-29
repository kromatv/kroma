//! The C library's functions that compare, copy and fill memory, for a program
//! linked to musl. musl compares a byte at a time and, on x86-64, starts a
//! string instruction for every copy: a server that copies mostly short pieces
//! spends up to half its processor time there. Its copies on ARM are good and
//! stay.
//!
//! Linking the crate is enough: `use kroma_copy as _;` in the binary. It is
//! compiled without built-ins, or the compiler would turn the body of a function
//! below into a call to that function.

#![no_builtins]
#![cfg_attr(not(test), no_std)]

mod compare;
#[cfg(target_arch = "x86_64")]
mod fill;
#[cfg(target_arch = "x86_64")]
mod piece;
#[cfg(target_arch = "x86_64")]
mod transfer;

pub use compare::compare;
#[cfg(target_arch = "x86_64")]
pub use {fill::fill, transfer::transfer};
