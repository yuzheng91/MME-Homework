from hw1 import perfect_match
from hw6 import analyze_protein_match

perfect_match("input.fasta", "human.fasta", output_csv="output.csv")

analyze_protein_match(
    perfect_match="output.csv",
    IEDB_human_correct="IEDB_human_correct.csv",
    output_file="final_result.csv"
)

print("✅ 所有步驟完成，結果存在 final_result.csv")