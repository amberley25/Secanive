# Kaggle workflow (private until publishing is approved)

1. Build the bundle: `src/`, `scripts/`, `data/frozen/` (dev, test_id, test_ood, manifest; train not needed for eval), `jobs.json`, and later `adapters/B`, `adapters/C` from AutoScientist.
2. `kaggle datasets create -p <bundle> -r zip` (first time) or `kaggle datasets version -p <bundle> -m "<msg>" -r zip`. Private by default.
3. `kaggle kernels push -p kaggle/eval` (GPU T4 x2, internet on, private).
4. `kaggle kernels status amberleya/sentinelai-eval`, then `kaggle kernels output amberleya/sentinelai-eval -p results/kaggle`.

From the cloud container, run the CLI through `/mnt/project-files/sentinelai/tools/kaggle_proxy_cli.py` with `KAGGLE_USERNAME=amberleya` and a dummy `KAGGLE_KEY` set in the shell only (the network proxy adds the real token).

First run: arm A on dev only (checks fp16 on the T4, Kaggle's transformers, and timing) before any test split is scored.
