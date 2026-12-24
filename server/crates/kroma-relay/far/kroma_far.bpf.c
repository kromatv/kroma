// SPDX-License-Identifier: GPL-2.0
/*
 * kroma_far: the kernel's own BBR, for a visitor who is far away and on a radio.
 *
 * A Wi-Fi card that leaves its channel for 50 to 120 ms loses everything that arrives
 * meanwhile. BBR takes that for a full or a policed line and stays slow long after it is
 * over, for longer the farther the visitor is. This keeps BBR's model of the line and
 * takes back what it does about a loss that no queue announced. docs/relay.md, "Visitors
 * far away", has the measurements.
 */
#include <linux/bpf.h>
#include <linux/types.h>
#include <stdbool.h>
#include <bpf/bpf_helpers.h>
#include <bpf/bpf_core_read.h>

#define FIRST_WINDOW 32
#define PATIENT_ROUNDS 8

enum tcp_ca_event { CA_EVENT_TX_START };
enum { CA_RECOVERY = 3, CA_LOSS = 4 };
enum { BBR_PROBE_RTT = 3 };

struct sock {};
struct rate_sample {};

struct inet_connection_sock {
	__u8 icsk_ca_state : 5;
	__u64 icsk_ca_priv[13];
} __attribute__((preserve_access_index));

struct tcp_sock {
	struct inet_connection_sock inet_conn;
	__u32 srtt_us;
	__u32 snd_cwnd;
} __attribute__((preserve_access_index));

struct bbr {
	__u32 min_rtt_us;
	__u32 min_rtt_stamp;
	__u32 probe_rtt_done_stamp;
	__u32 bw[6];
	__u32 rtt_cnt;
	__u32 next_rtt_delivered;
	__u64 cycle_mstamp;
	__u32 mode : 3, prev_ca_state : 3, packet_conservation : 1, round_start : 1, idle_restart : 1,
		probe_rtt_round_done : 1, unused : 13, lt_is_sampling : 1, lt_rtt_cnt : 7, lt_use_bw : 1;
	__u32 lt_bw;
	__u32 lt_last_delivered;
	__u32 lt_last_stamp;
	__u32 lt_last_lost;
	__u32 pacing_gain : 10, cwnd_gain : 10, full_bw_reached : 1, full_bw_cnt : 2, cycle_idx : 3,
		has_seen_rtt : 1, unused_b : 5;
	__u32 prior_cwnd;
	__u32 full_bw;
};

struct bbr___kernel {
	__u32 lt_bw;
	__u32 full_bw;
} __attribute__((preserve_access_index));

struct tcp_congestion_ops {
	void (*init)(struct sock *sk);
	void (*cong_control)(struct sock *sk);
	__u32 (*sndbuf_expand)(struct sock *sk);
	__u32 (*undo_cwnd)(struct sock *sk);
	void (*cwnd_event)(struct sock *sk);
	__u32 (*ssthresh)(struct sock *sk);
	__u32 (*min_tso_segs)(struct sock *sk);
	void (*set_state)(struct sock *sk);
	char name[16];
};

extern void bbr_init(struct sock *sk) __ksym;
extern __u32 bbr_sndbuf_expand(struct sock *sk) __ksym;
extern __u32 bbr_undo_cwnd(struct sock *sk) __ksym;
extern void bbr_cwnd_event(struct sock *sk, enum tcp_ca_event event) __ksym;
extern __u32 bbr_ssthresh(struct sock *sk) __ksym;
extern __u32 bbr_min_tso_segs(struct sock *sk) __ksym;
extern void bbr_set_state(struct sock *sk, __u8 state) __ksym;
extern void bbr_main(struct sock *sk, __u32 ack, int flag, const struct rate_sample *rs) __ksym __weak;
/* Until Linux 6.10. */
extern void bbr_main___before_6_10(struct sock *sk, const struct rate_sample *rs) __ksym __weak;

char LICENSE[] SEC("license") = "GPL";

static __always_inline bool same_bbr(void)
{
	return bpf_core_field_offset(struct bbr___kernel, lt_bw) == __builtin_offsetof(struct bbr, lt_bw) &&
	       bpf_core_field_offset(struct bbr___kernel, full_bw) == __builtin_offsetof(struct bbr, full_bw);
}

static __always_inline void kernel_main(__u64 *ctx)
{
	struct sock *sk = (void *)ctx[0];

	if (bpf_ksym_exists(bbr_main___before_6_10))
		bbr_main___before_6_10(sk, (void *)ctx[1]);
	else if (bpf_ksym_exists(bbr_main))
		bbr_main(sk, ctx[1], ctx[2], (void *)ctx[3]);
}

static __always_inline bool queue_is_short(struct tcp_sock *tp, struct bbr *bbr)
{
	return (tp->srtt_us >> 3) < bbr->min_rtt_us + (bbr->min_rtt_us >> 2);
}

static __always_inline void judge_the_start(struct tcp_sock *tp, struct bbr *bbr)
{
	if (bbr->full_bw_reached || !bbr->has_seen_rtt)
		return;
	if (!queue_is_short(tp, bbr))
		bbr->full_bw_reached = 1;
	else if (bbr->rtt_cnt < PATIENT_ROUNDS)
		bbr->full_bw_cnt = 0;
}

static __always_inline __u32 window_to_keep(struct tcp_sock *tp, struct bbr *bbr, __u8 state)
{
	if (state == CA_LOSS)
		return bbr->prior_cwnd;
	bbr->prev_ca_state = CA_RECOVERY;
	bbr->packet_conservation = 0;
	return tp->snd_cwnd;
}

SEC("struct_ops")
int far_main(__u64 *ctx)
{
	struct tcp_sock *tp = (void *)ctx[0];
	struct bbr *bbr = (void *)tp->inet_conn.icsk_ca_priv;
	__u8 state = BPF_CORE_READ_BITFIELD(&tp->inet_conn, icsk_ca_state);
	__u32 keep = 0;

	if (!same_bbr()) {
		kernel_main(ctx);
		return 0;
	}
	bbr->lt_is_sampling = 0;
	if (state >= CA_RECOVERY) {
		judge_the_start(tp, bbr);
		keep = window_to_keep(tp, bbr, state);
	}
	kernel_main(ctx);
	if (tp->snd_cwnd < keep && bbr->mode != BBR_PROBE_RTT)
		tp->snd_cwnd = keep;
	return 0;
}

SEC("struct_ops")
int far_init(__u64 *ctx)
{
	struct tcp_sock *tp = (void *)ctx[0];

	if (tp->snd_cwnd < FIRST_WINDOW)
		tp->snd_cwnd = FIRST_WINDOW;
	bbr_init((void *)ctx[0]);
	return 0;
}

SEC("struct_ops")
int far_sndbuf_expand(__u64 *ctx)
{
	return bbr_sndbuf_expand((void *)ctx[0]);
}

SEC("struct_ops")
int far_undo_cwnd(__u64 *ctx)
{
	return bbr_undo_cwnd((void *)ctx[0]);
}

SEC("struct_ops")
int far_cwnd_event(__u64 *ctx)
{
	bbr_cwnd_event((void *)ctx[0], ctx[1]);
	return 0;
}

SEC("struct_ops")
int far_ssthresh(__u64 *ctx)
{
	return bbr_ssthresh((void *)ctx[0]);
}

SEC("struct_ops")
int far_min_tso_segs(__u64 *ctx)
{
	return bbr_min_tso_segs((void *)ctx[0]);
}

SEC("struct_ops")
int far_set_state(__u64 *ctx)
{
	bbr_set_state((void *)ctx[0], ctx[1]);
	return 0;
}

SEC(".struct_ops")
struct tcp_congestion_ops kroma_far = {
	.init = (void *)far_init,
	.cong_control = (void *)far_main,
	.sndbuf_expand = (void *)far_sndbuf_expand,
	.undo_cwnd = (void *)far_undo_cwnd,
	.cwnd_event = (void *)far_cwnd_event,
	.ssthresh = (void *)far_ssthresh,
	.min_tso_segs = (void *)far_min_tso_segs,
	.set_state = (void *)far_set_state,
	.name = "kroma_far",
};
