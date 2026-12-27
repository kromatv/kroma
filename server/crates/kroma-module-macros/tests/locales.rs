const NONE: &[(&str, &str)] = kroma_module_macros::embedded_locales!();

#[test]
fn a_crate_beside_no_locales_folder_embeds_no_catalog() {
    assert_eq!(NONE, []);
}
