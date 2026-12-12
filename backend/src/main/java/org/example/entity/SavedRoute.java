package org.example.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "saved_routes")
public class SavedRoute {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false)
    private String routeKey;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false)
    private String distance;

    @Column(nullable = false)
    private String duration;

    private String rating;

    @Column(nullable = false)
    private boolean preset;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String waypointsJson;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public SavedRoute() {}

    public Long getId() { return id; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public String getRouteKey() { return routeKey; }
    public void setRouteKey(String routeKey) { this.routeKey = routeKey; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getDistance() { return distance; }
    public void setDistance(String distance) { this.distance = distance; }
    public String getDuration() { return duration; }
    public void setDuration(String duration) { this.duration = duration; }
    public String getRating() { return rating; }
    public void setRating(String rating) { this.rating = rating; }
    public boolean isPreset() { return preset; }
    public void setPreset(boolean preset) { this.preset = preset; }
    public String getWaypointsJson() { return waypointsJson; }
    public void setWaypointsJson(String waypointsJson) { this.waypointsJson = waypointsJson; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}