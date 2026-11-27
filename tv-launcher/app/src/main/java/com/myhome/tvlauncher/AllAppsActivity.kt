package com.myhome.tvlauncher

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.recyclerview.widget.GridLayoutManager
import androidx.recyclerview.widget.RecyclerView

class AllAppsActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setBackgroundDrawable(Themes.background(this))
        setContentView(R.layout.activity_all_apps)

        val grid = findViewById<RecyclerView>(R.id.grid)
        val adapter = TileAdapter()
        grid.layoutManager = GridLayoutManager(this, SPAN_COUNT)
        grid.adapter = adapter
        adapter.submit(loadTiles())

        grid.post { grid.findViewHolderForAdapterPosition(0)?.itemView?.requestFocus() }
    }

    private fun loadTiles(): List<Tile> {
        val pm = packageManager

        fun query(category: String) =
            pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(category), 0)

        // TV apps first, then regular launcher apps; one entry per package, never ourselves.
        val resolved = (query(Intent.CATEGORY_LEANBACK_LAUNCHER) + query(Intent.CATEGORY_LAUNCHER))
            .filter { it.activityInfo.packageName != packageName }
            .distinctBy { it.activityInfo.packageName }
            .sortedBy { it.loadLabel(pm).toString().lowercase() }

        return resolved.map { info ->
            val activity = info.activityInfo
            val banner = runCatching { activity.loadBanner(pm) }.getOrNull()
            val launchIntent = Intent(Intent.ACTION_MAIN)
                .setClassName(activity.packageName, activity.name)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

            Tile(
                key = "all:${activity.packageName}/${activity.name}",
                label = info.loadLabel(pm).toString(),
                kind = TileKind.GRID,
                image = banner ?: info.loadIcon(pm),
                isBanner = banner != null,
                accent = 0xFF2A3150.toInt(),
                onClick = {
                    try {
                        startActivity(launchIntent)
                    } catch (e: Exception) {
                        Toast.makeText(this, R.string.open_failed, Toast.LENGTH_SHORT).show()
                    }
                },
            )
        }
    }

    private companion object {
        const val SPAN_COUNT = 6
    }
}
