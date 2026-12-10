# Ordering Report: supplier list A to Z

*Changed 12/9. Andrew: "can you alphabetize the ordering report supplier list? The number is automated from NS, but they seem to move around and I'm having trouble finding them quickly."*

The supplier list above the board is in A to Z order by name. It was biggest first, so a supplier moved up and down the list as its count changed.

- NetSuite's vendor number in front is not part of the name. "0015 Almo Corporation" files under A, ahead of "0011 BSH Home Appliances".
- A supplier with no number ("TRANE U.S. INC.") files by its name like the rest. Capitals do not matter.
- **All suppliers** is first and **Unassigned** is last.
- The count beside each name is unchanged.

The supplier blocks down the page are not changed: biggest first, as the server sends them.

## For developers

`written-models.html`, in `render()`: the options are drawn from a copy of `board.suppliers` sorted by `supName()` (the name with a leading run of three or more digits removed), with `localeCompare` at base sensitivity. `board.suppliers` itself keeps the order `buildWrittenModelsBoard` gives it.

Tested 12/9 on a local copy with a made-up report: 15 checks of the list (including the sixteen supplier names from Andrew's screenshot, changed counts, and odd names), and the 63 checks of the Export button again.
