// SPDX-License-Identifier: GPL-2.0-or-later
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
#define SILENCE_US 40000
#define SPELL_US 2000000
#define PER_MILLE 1000
#define LEAST_REPAIR 250000
#define MOST_AWAY 333

enum tcp_ca_event { CA_EVENT_TX_START };
enum { CA_RECOVERY = 3, CA_LOSS = 4 };
enum { BBR_PROBE_RTT = 3 };
enum { CHRONO_RWND_LIMITED = 2 };

struct sock {
	unsigned long sk_pacing_rate;
} __attribute__((preserve_access_index));

struct rate_sample {};

struct inet_connection_sock {
	__u8 icsk_ca_state : 5;
	__u64 icsk_ca_priv[13];
} __attribute__((preserve_access_index));

struct tcp_sock {
	struct inet_connection_sock inet_conn;
	__u32 srtt_us;
	__u32 snd_cwnd;
	__u32 mss_cache;
	__u32 lost_out;
	__u8 chrono_type : 2;
} __attribute__((preserve_access_index));

struct absence {
	__u64 heard;
	__u64 spell_began;
	__u32 spell_away_us;
	__u32 away;
};

struct {
	__uint(type, BPF_MAP_TYPE_SK_STORAGE);
	__uint(map_flags, BPF_F_NO_PREALLOC);
	__type(key, int);
	__type(value, struct absence);
} absences SEC(".maps");

struct bbr {
	__u32 min_rtt_us;
	__u32 min_rtt_stamp;
	__u32 probe_rtt_done_stamp;
	__u32 bw[6];
	__u32 rtt_cnt;
	__u32 next_rtt_delivered;
	__u64 cycle_mstamp;
	__u32 mode : 3;
	__u32 prev_ca_state : 3;
	__u32 packet_conservation : 1;
	__u32 round_start : 1;
	__u32 idle_restart : 1;
	__u32 probe_rtt_round_done : 1;
	__u32 unused : 13;
	__u32 lt_is_sampling : 1;
	__u32 lt_rtt_cnt : 7;
	__u32 lt_use_bw : 1;
	__u32 lt_bw;
	__u32 lt_last_delivered;
	__u32 lt_last_stamp;
	__u32 lt_last_lost;
	__u32 pacing_gain : 10;
	__u32 cwnd_gain : 10;
	__u32 full_bw_reached : 1;
	__u32 full_bw_cnt : 2;
	__u32 cycle_idx : 3;
	__u32 has_seen_rtt : 1;
	__u32 unused_b : 5;
	__u32 prior_cwnd;
	__u32 full_bw;
};

struct bbr___kernel {
	__u32 lt_bw;
	__u32 full_bw;
} __attribute__((preserve_access_index));

enum { TCP_CONG_NON_RESTRICTED = 1 };

struct tcp_congestion_ops {
	void (*init)(struct sock *sk);
	void (*cong_control)(struct sock *sk);
	__u32 (*sndbuf_expand)(struct sock *sk);
	__u32 (*undo_cwnd)(struct sock *sk);
	void (*cwnd_event)(struct sock *sk);
	__u32 (*ssthresh)(struct sock *sk);
	__u32 (*min_tso_segs)(struct sock *sk);
	void (*set_state)(struct sock *sk);
	__u32 flags;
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

static __always_inline void kernel_main(const __u64 *ctx)
{
	struct sock *sk = (void *)ctx[0];

	if (bpf_ksym_exists(bbr_main___before_6_10))
		bbr_main___before_6_10(sk, (void *)ctx[1]);
	else if (bpf_ksym_exists(bbr_main))
		bbr_main(sk, ctx[1], ctx[2], (void *)ctx[3]);
}

static __always_inline bool queue_is_short(const struct tcp_sock *tp, const struct bbr *bbr)
{
	return (tp->srtt_us >> 3) < bbr->min_rtt_us + (bbr->min_rtt_us >> 2);
}

static __always_inline void judge_the_start(const struct tcp_sock *tp, struct bbr *bbr)
{
	if (bbr->full_bw_reached || !bbr->has_seen_rtt)
		return;
	if (!queue_is_short(tp, bbr))
		bbr->full_bw_reached = 1;
	else if (bbr->rtt_cnt < PATIENT_ROUNDS)
		bbr->full_bw_cnt = 0;
}

static __always_inline __u32 window_to_keep(const struct tcp_sock *tp, struct bbr *bbr, __u8 state)
{
	if (state == CA_LOSS)
		return bbr->prior_cwnd;
	bbr->prev_ca_state = CA_RECOVERY;
	bbr->packet_conservation = 0;
	return tp->snd_cwnd;
}

static __always_inline void close_the_spell(struct absence *absence, __u64 now)
{
	__u64 length = (now - absence->spell_began) / 1000;
	__u32 away = length ? (__u64)absence->spell_away_us * PER_MILLE / length : 0;

	if (length < SPELL_US)
		return;
	absence->away = (absence->away + (away < MOST_AWAY ? away : MOST_AWAY)) / 2;
	absence->spell_began = now;
	absence->spell_away_us = 0;
}

static __always_inline void listen_for_silence(struct absence *absence, __u8 state)
{
	__u64 now = bpf_ktime_get_ns();
	__u64 silence = (now - absence->heard) / 1000;

	if (!absence->spell_began)
		absence->spell_began = now;
	else if (silence > SILENCE_US && state >= CA_RECOVERY && silence < SPELL_US)
		absence->spell_away_us += silence;
	absence->heard = now;
	close_the_spell(absence, now);
}

static __always_inline void spread_the_repair(struct sock *sk, const struct tcp_sock *tp)
{
	__u64 repair = (__u64)tp->lost_out * tp->mss_cache * 2 * 1000000 / ((tp->srtt_us >> 3) + 1);

	if (BPF_CORE_READ_BITFIELD(tp, chrono_type) >= CHRONO_RWND_LIMITED && repair && repair < sk->sk_pacing_rate)
		sk->sk_pacing_rate = repair > LEAST_REPAIR ? repair : LEAST_REPAIR;
}

static __always_inline void make_up_for_absence(struct sock *sk, const struct absence *absence)
{
	sk->sk_pacing_rate = (__u64)sk->sk_pacing_rate * PER_MILLE / (PER_MILLE - (absence->away & 511));
}

SEC("struct_ops")
int far_main(const __u64 *ctx)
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
		bbr->min_rtt_stamp = bpf_jiffies64();
	}
	kernel_main(ctx);
	if (tp->snd_cwnd < keep && bbr->mode != BBR_PROBE_RTT)
		tp->snd_cwnd = keep;
	if (bbr->full_bw_reached) {
		struct absence *absence = bpf_sk_storage_get(&absences, tp, 0, BPF_SK_STORAGE_GET_F_CREATE);

		if (absence) {
			listen_for_silence(absence, state);
			make_up_for_absence((void *)tp, absence);
			if (state >= CA_RECOVERY)
				spread_the_repair((void *)tp, tp);
		}
	}
	return 0;
}

SEC("struct_ops")
int far_init(const __u64 *ctx)
{
	struct tcp_sock *tp = (void *)ctx[0];

	if (tp->snd_cwnd < FIRST_WINDOW)
		tp->snd_cwnd = FIRST_WINDOW;
	bbr_init((void *)ctx[0]);
	return 0;
}

SEC("struct_ops")
int far_sndbuf_expand(const __u64 *ctx)
{
	return bbr_sndbuf_expand((void *)ctx[0]);
}

SEC("struct_ops")
int far_undo_cwnd(const __u64 *ctx)
{
	return bbr_undo_cwnd((void *)ctx[0]);
}

SEC("struct_ops")
int far_cwnd_event(const __u64 *ctx)
{
	bbr_cwnd_event((void *)ctx[0], ctx[1]);
	return 0;
}

SEC("struct_ops")
int far_ssthresh(const __u64 *ctx)
{
	return bbr_ssthresh((void *)ctx[0]);
}

SEC("struct_ops")
int far_min_tso_segs(const __u64 *ctx)
{
	return bbr_min_tso_segs((void *)ctx[0]);
}

SEC("struct_ops")
int far_set_state(const __u64 *ctx)
{
	bbr_set_state((void *)ctx[0], ctx[1]);
	return 0;
}

SEC(".struct_ops")
struct tcp_congestion_ops kroma_far = {
	.init = (void *)&far_init,
	.cong_control = (void *)&far_main,
	.sndbuf_expand = (void *)&far_sndbuf_expand,
	.undo_cwnd = (void *)&far_undo_cwnd,
	.cwnd_event = (void *)&far_cwnd_event,
	.ssthresh = (void *)&far_ssthresh,
	.min_tso_segs = (void *)&far_min_tso_segs,
	.set_state = (void *)&far_set_state,
	.flags = TCP_CONG_NON_RESTRICTED,
	.name = "kroma_far",
};
