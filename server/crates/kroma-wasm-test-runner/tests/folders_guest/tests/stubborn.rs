fn main() {
    let asked = |flag| std::env::args().any(|arg| arg == flag);
    println!("it will not say what it holds");
    if asked("--help") || asked("--stop") {
        std::process::abort();
    }
    std::process::exit(3);
}
