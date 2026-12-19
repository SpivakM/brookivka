package org.example.dto;

public class AiChatRequestDto {
    private String landmarkName;
    private String context;
    private String userMessage;
    private String suggestedRoutesContext;
    private String language;

    public AiChatRequestDto() {}

    public String getLandmarkName() { return landmarkName; }
    public void setLandmarkName(String landmarkName) { this.landmarkName = landmarkName; }

    public String getContext() { return context; }
    public void setContext(String context) { this.context = context; }

    public String getUserMessage() { return userMessage; }
    public void setUserMessage(String userMessage) { this.userMessage = userMessage; }

    public String getSuggestedRoutesContext() { return suggestedRoutesContext; }
    public void setSuggestedRoutesContext(String suggestedRoutesContext) { this.suggestedRoutesContext = suggestedRoutesContext; }

    public String getLanguage() { return language; }
    public void setLanguage(String language) { this.language = language; }
}