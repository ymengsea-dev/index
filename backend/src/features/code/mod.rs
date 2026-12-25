//! Runs code blocks (E-11 to E-16). Nothing runs by itself: a program starts only through
//! `run::start`, when the user presses Run. Import and sync must never call it.

pub mod commands;
pub mod config;
pub mod consent;
pub mod error;
pub mod process;
pub mod run;
pub mod runs;
pub mod trust;
