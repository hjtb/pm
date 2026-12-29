from typing import Literal

from app.models import Board

Source = Literal["user", "ai", "mcp"]


def describe_changes(old: Board, new: Board) -> list[str]:
    """One summary per change from old to new. Reordering within a column is not logged."""
    old_titles = {column.id: column.title for column in old.columns}
    new_titles = {column.id: column.title for column in new.columns}
    old_place = {card_id: column.id for column in old.columns for card_id in column.cardIds}
    new_place = {card_id: column.id for column in new.columns for card_id in column.cardIds}

    changes = [
        f'Renamed column "{old_titles[column_id]}" to "{title}"'
        for column_id, title in new_titles.items()
        if title != old_titles[column_id]
    ]
    for card_id, card in new.cards.items():
        before = old.cards.get(card_id)
        if before is None:
            changes.append(f'Added card "{card.title}" to {new_titles[new_place[card_id]]}')
            continue
        if before.title != card.title or before.details != card.details:
            changes.append(f'Edited card "{card.title}"')
        if old_place[card_id] != new_place[card_id]:
            changes.append(
                f'Moved card "{card.title}" from {new_titles[old_place[card_id]]}'
                f" to {new_titles[new_place[card_id]]}"
            )
    for card_id, card in old.cards.items():
        if card_id not in new.cards:
            changes.append(f'Deleted card "{card.title}" from {old_titles[old_place[card_id]]}')
    return changes
