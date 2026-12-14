from sentinel.data.split import assign_row, assign_split, signature


def test_near_duplicates_share_signature():
    a = "2025-01-02T03:04:05Z sshd[123]: Accepted password for alice from 10.0.0.5 port 50122"
    b = "2024-07-08T09:10:11Z sshd[999]: Accepted password for bob from 192.168.1.9 port 2222"
    assert signature(a) == signature(b)


def test_assignment_deterministic_and_grouped():
    sig = signature("proc=0 cmd=whoami")
    assert len({assign_split(sig, 7, 0.1, 0.2) for _ in range(5)}) == 1


def test_fractions_roughly_respected():
    sigs = [f"template {i} x" for i in range(20000)]
    splits = [assign_split(s, 7, 0.1, 0.2) for s in sigs]
    assert abs(splits.count("test") / len(sigs) - 0.2) < 0.02
    assert abs(splits.count("dev") / len(sigs) - 0.1) < 0.02


def test_ood_sources_fully_held_out():
    assert assign_row("anything", "iam", 7, 0.1, 0.2, {"iam"}) == "test_ood"
    assert assign_row("anything", "linux", 7, 0.1, 0.2, {"iam"}) != "test_ood"
