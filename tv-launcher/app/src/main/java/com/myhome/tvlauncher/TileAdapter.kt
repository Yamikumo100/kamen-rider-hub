package com.myhome.tvlauncher

import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.TextView
import androidx.recyclerview.widget.RecyclerView

class TileAdapter : RecyclerView.Adapter<TileAdapter.VH>() {

    private val tiles = mutableListOf<Tile>()

    fun submit(list: List<Tile>) {
        tiles.clear()
        tiles.addAll(list)
        notifyDataSetChanged()
    }

    override fun getItemCount() = tiles.size

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
        val view = LayoutInflater.from(parent.context).inflate(R.layout.item_tile, parent, false)
        return VH(view)
    }

    override fun onBindViewHolder(holder: VH, position: Int) = holder.bind(tiles[position])

    class VH(view: View) : RecyclerView.ViewHolder(view) {
        private val card: FrameLayout = view.findViewById(R.id.card)
        private val image: ImageView = view.findViewById(R.id.image)
        private val inside: TextView = view.findViewById(R.id.inside_label)
        private val below: TextView = view.findViewById(R.id.label)
        private var alwaysShowLabel = false

        init {
            view.setOnFocusChangeListener { _, hasFocus -> animateFocus(hasFocus) }
        }

        fun bind(tile: Tile) {
            val res = itemView.resources
            val density = res.displayMetrics.density
            fun dp(v: Int) = (v * density).toInt()

            val (w, h) = when (tile.kind) {
                TileKind.APP -> res.getDimensionPixelSize(R.dimen.app_tile_w) to
                    res.getDimensionPixelSize(R.dimen.app_tile_h)
                TileKind.INPUT -> res.getDimensionPixelSize(R.dimen.input_tile_w) to
                    res.getDimensionPixelSize(R.dimen.input_tile_h)
                TileKind.GRID -> res.getDimensionPixelSize(R.dimen.grid_tile_w) to
                    res.getDimensionPixelSize(R.dimen.grid_tile_h)
            }

            card.layoutParams = card.layoutParams.apply { width = w; height = h }
            below.layoutParams = below.layoutParams.apply { width = w }

            card.background = GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                intArrayOf(tile.accent, darken(tile.accent)),
            ).apply { cornerRadius = res.getDimension(R.dimen.tile_corner) }

            // Inputs, and apps without a banner, get their name printed inside the tile.
            val labelInside = tile.kind == TileKind.INPUT || (tile.kind == TileKind.APP && !tile.isBanner)

            image.setImageDrawable(tile.image)
            if (tile.isBanner) {
                image.scaleType = ImageView.ScaleType.CENTER_CROP
                image.setPadding(0, 0, 0, 0)
            } else {
                image.scaleType = ImageView.ScaleType.FIT_CENTER
                val pad = dp(14)
                image.setPadding(pad, pad, pad, if (labelInside) dp(28) else pad)
            }

            inside.text = tile.label
            inside.visibility = if (labelInside && tile.showLabel) View.VISIBLE else View.GONE
            below.text = tile.label
            below.visibility = if (labelInside) View.GONE else View.VISIBLE

            alwaysShowLabel = tile.kind == TileKind.GRID
            // Recycled views can arrive mid-animation, so reset to the correct resting state.
            val focused = itemView.hasFocus()
            card.scaleX = if (focused) FOCUS_SCALE else 1f
            card.scaleY = if (focused) FOCUS_SCALE else 1f
            below.alpha = if (focused || alwaysShowLabel) 1f else 0f

            itemView.setOnClickListener { tile.onClick() }
        }

        private fun animateFocus(hasFocus: Boolean) {
            val density = itemView.resources.displayMetrics.density
            val scale = if (hasFocus) FOCUS_SCALE else 1f
            // Raise the whole item so the enlarged tile draws on top of its neighbours.
            itemView.translationZ = if (hasFocus) 100f else 0f
            card.animate()
                .scaleX(scale)
                .scaleY(scale)
                .translationZ(if (hasFocus) 16f * density else 0f)
                .setDuration(150)
                .start()
            below.animate()
                .alpha(if (hasFocus || alwaysShowLabel) 1f else 0f)
                .setDuration(150)
                .start()
        }

        private fun darken(color: Int, factor: Float = 0.45f): Int = Color.rgb(
            (Color.red(color) * factor).toInt(),
            (Color.green(color) * factor).toInt(),
            (Color.blue(color) * factor).toInt(),
        )

        private companion object {
            const val FOCUS_SCALE = 1.12f
        }
    }
}
