// SPDX-License-Identifier: GPL-2.0-or-later
/* Puts kroma_far into the running kernel, or takes it out: far load FILE, far unload. */
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <bpf/bpf.h>
#include <bpf/libbpf.h>

#define NAME "kroma_far"

static int fail(const char *what)
{
	fprintf(stderr, "%s: %s\n", what, strerror(errno));
	return 1;
}

static int is_ours(int map)
{
	struct bpf_map_info info = {};
	__u32 size = sizeof(info);

	return !bpf_map_get_info_by_fd(map, &info, &size) &&
	       info.type == BPF_MAP_TYPE_STRUCT_OPS && !strcmp(info.name, NAME);
}

static int unload(void)
{
	__u32 id = 0;
	__u32 first = 0;

	while (!bpf_map_get_next_id(id, &id)) {
		int map = bpf_map_get_fd_by_id(id);

		if (map < 0)
			continue;
		if (is_ours(map) && bpf_map_delete_elem(map, &first) && errno != EINPROGRESS && errno != ENOENT)
			return fail("take " NAME " out");
		close(map);
	}
	return 0;
}

static int load(const char *file)
{
	struct bpf_object *object = bpf_object__open_file(file, NULL);

	if (!object)
		return fail(file);
	if (bpf_object__load(object))
		return fail("load " NAME);
	if (unload())
		return 1;
	if (!bpf_map__attach_struct_ops(bpf_object__find_map_by_name(object, NAME)))
		return fail("register " NAME);
	return 0;
}

int main(int count, char **words)
{
	if (count == 3 && !strcmp(words[1], "load"))
		return load(words[2]);
	if (count == 2 && !strcmp(words[1], "unload"))
		return unload();
	fprintf(stderr, "far load FILE | far unload\n");
	return 2;
}
